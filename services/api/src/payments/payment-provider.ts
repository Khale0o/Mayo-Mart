export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

export type ProviderPaymentState =
  | 'REQUIRES_PAYMENT_METHOD'
  | 'REQUIRES_ACTION'
  | 'PROCESSING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'CANCELLED';

export interface ProviderIntentResult {
  reference: string;
  attemptReference: string;
  state: ProviderPaymentState;
  safeErrorCode?: string;
  safeErrorMessage?: string;
}

export interface ProviderRefundResult {
  reference: string;
  state: 'PROCESSING' | 'SUCCEEDED' | 'FAILED';
  safeErrorCode?: string;
  safeErrorMessage?: string;
}

export interface NormalizedProviderEvent {
  provider: string;
  eventId: string;
  eventType: string;
  paymentReference: string;
  state: ProviderPaymentState;
  safeMetadata?: Record<string, string>;
}

export interface PaymentProvider {
  readonly name: string;
  createIntent(input: {
    internalIntentId: string;
    amount: string;
    currency: string;
    idempotencyKey: string;
  }): Promise<ProviderIntentResult>;
  inspectIntent(reference: string): Promise<ProviderIntentResult>;
  cancelIntent(reference: string): Promise<ProviderIntentResult>;
  requestRefund(input: {
    internalRefundId: string;
    paymentReference: string;
    amount: string;
    currency: string;
    idempotencyKey: string;
  }): Promise<ProviderRefundResult>;
  parseAndVerifyEvent(payload: unknown): Promise<NormalizedProviderEvent>;
}
