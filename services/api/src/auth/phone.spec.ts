import { normalizeVerifiedPhone } from './phone';

describe('normalizeVerifiedPhone', () => {
  it('normalizes harmless formatting to canonical E.164', () => {
    expect(normalizeVerifiedPhone(' +20 (100) 123-4567 ')).toBe('+201001234567');
  });

  it.each(['201001234567', '+0123456789', '+123', '+1234567890123456', '+20abc'])(
    'rejects invalid verified phone %s',
    (phone) => {
      expect(() => normalizeVerifiedPhone(phone)).toThrow('E.164');
    },
  );
});
