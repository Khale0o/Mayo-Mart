import { BadRequestException, Injectable } from '@nestjs/common';
import type {
  NormalizedProviderEvent,
  PaymentProvider,
  ProviderIntentResult,
  ProviderRefundResult,
  ProviderPaymentState,
} from './payment-provider';

@Injectable()
export class FakePaymentProviderService implements PaymentProvider {
  public readonly name = 'FAKE';

  public createIntent(input: { internalIntentId: string }): Promise<ProviderIntentResult> {
    return Promise.resolve({
      reference: `fake_pi_${input.internalIntentId}`,
      attemptReference: `fake_attempt_${input.internalIntentId}`,
      state: 'REQUIRES_PAYMENT_METHOD',
    });
  }

  public inspectIntent(reference: string): Promise<ProviderIntentResult> {
    return Promise.resolve({
      reference,
      attemptReference: `${reference}_inspect`,
      state: 'PROCESSING',
    });
  }

  public cancelIntent(reference: string): Promise<ProviderIntentResult> {
    return Promise.resolve({
      reference,
      attemptReference: `${reference}_cancel`,
      state: 'CANCELLED',
    });
  }

  public requestRefund(input: {
    internalRefundId: string;
    idempotencyKey: string;
  }): Promise<ProviderRefundResult> {
    if (input.idempotencyKey.startsWith('processing-')) {
      return Promise.resolve({
        reference: `fake_re_${input.internalRefundId}`,
        state: 'PROCESSING',
      });
    }
    if (input.idempotencyKey.startsWith('fail-')) {
      return Promise.resolve({
        reference: `fake_re_${input.internalRefundId}`,
        state: 'FAILED',
        safeErrorCode: 'FAKE_REFUND_FAILED',
        safeErrorMessage: 'The simulated refund failed',
      });
    }
    return Promise.resolve({
      reference: `fake_re_${input.internalRefundId}`,
      state: 'SUCCEEDED',
    });
  }

  public parseAndVerifyEvent(payload: unknown): Promise<NormalizedProviderEvent> {
    if (!this.isEvent(payload)) throw new BadRequestException('Invalid fake provider event');
    return Promise.resolve(payload);
  }

  public event(
    paymentReference: string,
    state: ProviderPaymentState,
    eventId: string,
  ): NormalizedProviderEvent {
    return {
      provider: this.name,
      eventId,
      eventType: `payment.${state.toLowerCase()}`,
      paymentReference,
      state,
      safeMetadata: { simulator: 'true' },
    };
  }

  public refundEvent(
    paymentReference: string,
    refundId: string,
    refundReference: string,
    state: 'PROCESSING' | 'SUCCEEDED' | 'FAILED',
    eventId: string,
  ): NormalizedProviderEvent {
    return {
      provider: this.name,
      eventId,
      eventType: `refund.${state.toLowerCase()}`,
      paymentReference,
      state,
      safeMetadata: { simulator: 'true', refundId, refundReference },
    };
  }

  private isEvent(value: unknown): value is NormalizedProviderEvent {
    if (!value || typeof value !== 'object') return false;
    const event = value as Partial<NormalizedProviderEvent>;
    return (
      event.provider === 'FAKE' &&
      typeof event.eventId === 'string' &&
      typeof event.eventType === 'string' &&
      typeof event.paymentReference === 'string' &&
      typeof event.state === 'string'
    );
  }
}
