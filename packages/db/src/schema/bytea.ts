import { customType } from 'drizzle-orm/pg-core';

/** Ciphertext. Drizzle has no built-in `bytea`; the driver already reads and writes Buffers. */
export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
});
