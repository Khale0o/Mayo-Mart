import { environmentSchema } from './environment';

describe('worker environment', () => {
  it('accepts safe local defaults', () => {
    const result = environmentSchema.validate({});
    const value = result.value as { REDIS_URL: string };

    expect(result.error).toBeUndefined();
    expect(value.REDIS_URL).toBe('redis://localhost:6379');
  });

  it('rejects non-Redis connection URLs', () => {
    const result = environmentSchema.validate({ REDIS_URL: 'https://example.com' });

    expect(result.error).toBeDefined();
  });
});
