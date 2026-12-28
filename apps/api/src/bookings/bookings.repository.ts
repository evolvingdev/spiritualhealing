import { Inject, Injectable } from '@nestjs/common';
import type { Database } from '@spiritualhealing/db';
import { DATABASE } from '../database/database.module.js';
import { BookingStore } from './booking-store.js';

/** Opens booking stores: one for plain reads, and one per transaction. */
@Injectable()
export class BookingsRepository {
  readonly reads: BookingStore;

  constructor(@Inject(DATABASE) private readonly db: Database) {
    this.reads = new BookingStore(db);
  }

  inTransaction<Result>(work: (store: BookingStore) => Promise<Result>): Promise<Result> {
    return this.db.transaction((tx) => work(new BookingStore(tx)));
  }
}
