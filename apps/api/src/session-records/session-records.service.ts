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

/** A booking whose records the caller may use, and whose client still exists. */
interface RecordedBooking {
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
    const intake = await this.records.findIntake(bookingId);
    return this.open('session_intakes', { bookingId, clientId: auth.userId }, intake);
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
    const session = { bookingId, clientId: auth.userId };
    const encrypted = await this.cipher.encrypt(locate('session_intakes', session), content);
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
    return this.open('session_intakes', session, intake);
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
    return this.open('session_notes', session, notes);
  }

  async saveNotes(
    auth: AuthContext,
    bookingId: BookingId,
    { content }: SaveSessionRecordRequest,
    correlationId: string,
  ): Promise<SessionRecord> {
    const session = await this.requirePractitionerSession(auth, bookingId);
    const encrypted = await this.cipher.encrypt(locate('session_notes', session), content);
    await this.records.saveNotes(
      bookingId,
      session.clientId,
      auth.userId,
      encrypted,
      accessBy(auth, session, 'practitioner.notes_saved', correlationId),
    );
    return this.open('session_notes', session, await this.records.findNotes(bookingId));
  }

  private async open(
    table: RecordTable,
    session: RecordedBooking,
    record: EncryptedRecord | null,
  ): Promise<SessionRecord> {
    return sessionRecordSchema.parse(
      record === null
        ? { content: null, updatedAt: null }
        : {
            content: await this.cipher.decrypt(locate(table, session), record.content),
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
  ): Promise<RecordedBooking> {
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

/** Notes belong to the practitioner but are about the client, so both kinds are bound to the client. */
function locate(table: RecordTable, { bookingId, clientId }: RecordedBooking): FieldLocation {
  return { table, column: 'content', recordId: bookingId, ownerId: clientId };
}

function accessBy(
  auth: AuthContext,
  { bookingId, clientId }: RecordedBooking,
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
