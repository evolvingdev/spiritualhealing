import { Global, Module } from '@nestjs/common';
import { PAYMENT_PROVIDER } from './payment-provider.js';
import { RazorpayClient } from './razorpay.client.js';

@Global()
@Module({
  providers: [{ provide: PAYMENT_PROVIDER, useClass: RazorpayClient }],
  exports: [PAYMENT_PROVIDER],
})
export class RazorpayModule {}
