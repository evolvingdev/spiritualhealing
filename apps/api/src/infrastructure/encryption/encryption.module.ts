import { Global, Module } from '@nestjs/common';
import { AwsFieldCipher } from './aws-field-cipher.js';
import { FIELD_CIPHER } from './field-cipher.js';

@Global()
@Module({
  providers: [{ provide: FIELD_CIPHER, useClass: AwsFieldCipher }],
  exports: [FIELD_CIPHER],
})
export class EncryptionModule {}
