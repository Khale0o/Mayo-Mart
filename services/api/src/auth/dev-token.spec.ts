import { signDevelopmentToken, verifyDevelopmentToken } from './dev-token';

describe('development tokens', () => {
  const secret = 'local-only-secret-with-at-least-32-characters';

  it('signs a short-lived fixed persona without accepting arbitrary identity', () => {
    const now = Date.UTC(2026, 6, 30);
    const result = signDevelopmentToken('CUSTOMER', secret, now);
    expect(verifyDevelopmentToken(result.token, secret, now)).toEqual(
      expect.objectContaining({
        subject: 'dev-customer',
        phoneNumber: '+201000000001',
      }),
    );
    expect(new Date(result.expiresAt).getTime() - now).toBe(15 * 60 * 1000);
  });

  it('rejects tampering and expiration', () => {
    const now = Date.UTC(2026, 6, 30);
    const result = signDevelopmentToken('RUNNER', secret, now);
    expect(() => verifyDevelopmentToken(`${result.token}x`, secret, now)).toThrow();
    expect(() => verifyDevelopmentToken(result.token, secret, now + 16 * 60 * 1000)).toThrow();
  });
});
