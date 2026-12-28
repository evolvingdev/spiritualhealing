import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { AuditAction } from '@spiritualhealing/db';
import {
  canPractitionerUseRecords,
  canWriteIntake,
  currentStatus,
  type BookingId,
  type UserId,
} from '@spiritualhealing/domain';
import {
  sessionRecordSchema,
  type SaveSessionRecordRequest,
  type SessionRecord,
} from '@spiritualhealing/shared';
import type { AuditEvent } from '../audit/audit-log.js';
import type { AuthContext } from '../auth/auth-context.js';
import type { BookingDetails } from '../bookings/booking-store.js';
import { BookingsRepository } from '../bookings/bookings.repository.js';
import { InvalidBookingStateError, NotFoundError } from '../common/errors/app-error.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { ConsentsService } from '../consents/consents.service.js';
import {
  FIELD_CIPHER,
  type FieldCipher,
  type FieldLocation,
} from '../infrastructure/encryption/field-cipher.js';
import { SessionRecordsRepository, type EncryptedRecord } from './session-records.repository.js';

type RecordTable = 'session_intakes' | 'session_notes';

/** A booking whose practitioner may use its records, and whose client still exists. */
interface PractitionerSession {
  readonly bookingId: BookingId;
  readonly clientId: UserId;
}

/**
 * Intake answers and session notes. Ownership and the booking's state are always checked before
 * anything is decrypted, and everything a practitioner opens or writes is audited.
 */
@Injectable()
export class SessionRecordsService implements OnModuleInit {
  constructor(
    @Inject(BookingsRepository) private readonly bookings: BookingsRepository,
    @Inject(SessionRecordsRepository) private readonly records: SessionRecordsRepository,
    @Inject(ConsentsService) private readonly consents: ConsentsService,
    @Inject(FIELD_CIPHER) private readonly cipher: FieldCipher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.consents.registerEraser('session_records', (tx, userId) =>
      this.records.eraseClient(tx, userId),
    );
  }

  async getOwnIntake(auth: AuthContext, bookingId: BookingId): Promise<SessionRecord> {
    await this.requireClientBooking(auth, bookingId);
    return this.open('session_intakes', bookingId, await this.records.findIntake(bookingId));
  }

  async saveOwnIntake(
    auth: AuthContext,
    bookingId: BookingId,
    { content }: SaveSessionRecordRequest,
  ): Promise<SessionRecord> {
    const booking = await this.requireClientBooking(auth, bookingId);
    const now = this.clock.now();
    if (!canWriteIntake({ status: currentStatus(booking, now), endsAt: booking.endsAt }, now)) {
      throw new InvalidBookingStateError('The intake is closed for this booking');
    }
    const encrypted = await this.cipher.encrypt(locate('session_intakes', bookingId), content);
    await this.records.saveIntake(bookingId, auth.userId, encrypted);
    return this.getOwnIntake(auth, bookingId);
  }

  async getClientIntake(
    auth: AuthContext,
    bookingId: BookingId,
    correlationId: string,
  ): Promise<SessionRecord> {
    const session = await this.requirePractitionerSession(auth, bookingId);
    const intake = await this.records.findIntake(bookingId);
    await this.records.recordAccess(
      accessBy(auth, session, 'practitioner.intake_viewed', correlationId),
    );
    return this.open('session_intakes', bookingId, intake);
  }

  async getNotes(
    auth: AuthContext,
    bookingId: BookingId,
    correlationId: string,
  ): Promise<SessionRecord> {
    const session = await this.requirePractitionerSession(auth, bookingId);
    const notes = await this.records.findNotes(bookingId);
    await this.records.recordAccess(
      accessBy(auth, session, 'practitioner.notes_viewed', correlationId),
    );
    return this.open('session_notes', bookingId, notes);
  }

  async saveNotes(
    auth: AuthContext,
    bookingId: BookingId,
    { content }: SaveSessionRecordRequest,
    correlationId: string,
  ): Promise<SessionRecord> {
    const session = await this.requirePractitionerSession(auth, bookingId);
    const encrypted = await this.cipher.encrypt(locate('session_notes', bookingId), content);
    await this.records.saveNotes(
      bookingId,
      session.clientId,
      auth.userId,
      encrypted,
      accessBy(auth, session, 'practitioner.notes_saved', correlationId),
    );
    return this.open('session_notes', bookingId, await this.records.findNotes(bookingId));
  }

  private async open(
    table: RecordTable,
    bookingId: BookingId,
    record: EncryptedRecord | null,
  ): Promise<SessionRecord> {
    return sessionRecordSchema.parse(
      record === null
        ? { content: null, updatedAt: null }
        : {
            content: await this.cipher.decrypt(locate(table, bookingId), record.content),
            updatedAt: record.updatedAt.toISOString(),
          },
    );
  }

  private async requireClientBooking(
    auth: AuthContext,
    bookingId: BookingId,
  ): Promise<BookingDetails> {
    const booking = await this.bookings.reads.find(
      { kind: 'client', clientId: auth.userId },
      bookingId,
    );
    if (booking === null) {
      throw new NotFoundError('No such booking for this client');
    }
    return booking;
  }

  /** The same 404 for another practitioner's booking and for one whose records are closed. */
  private async requirePractitionerSession(
    auth: AuthContext,
    bookingId: BookingId,
  ): Promise<PractitionerSession> {
    const booking = await this.bookings.reads.find(
      { kind: 'practitioner', practitionerId: auth.userId },
      bookingId,
    );
    if (
      booking === null ||
      booking.clientId === null ||
      !canPractitionerUseRecords(booking.status)
    ) {
      throw new NotFoundError('No session with records this practitioner may use');
    }
    return { bookingId, clientId: booking.clientId };
  }
}

function locate(table: RecordTable, bookingId: BookingId): FieldLocation {
  return { table, column: 'content', recordId: bookingId };
}

function accessBy(
  auth: AuthContext,
  { bookingId, clientId }: PractitionerSession,
  action: AuditAction,
  correlationId: string,
): AuditEvent {
  return {
    action,
    actorUserId: auth.userId,
    targetUserId: clientId,
    correlationId,
    details: { bookingId },
  };
}
