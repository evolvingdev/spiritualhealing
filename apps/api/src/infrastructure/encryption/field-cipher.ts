/** Where a value is stored. Bound to the ciphertext, so it only decrypts in that exact place. */
export interface FieldLocation {
  readonly table: string;
  readonly column: string;
  readonly recordId: string;
}

/**
 * Encrypts special-category fields before they reach the database (ADR 0020). Both calls may go
 * to AWS KMS: never make them inside a database transaction, and check authorization first.
 */
export interface FieldCipher {
  encrypt(location: FieldLocation, plaintext: string): Promise<Buffer>;
  decrypt(location: FieldLocation, ciphertext: Buffer): Promise<string>;
}

export const FIELD_CIPHER = Symbol('FIELD_CIPHER');
