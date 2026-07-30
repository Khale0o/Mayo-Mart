const E164_PATTERN = /^\+[1-9]\d{7,14}$/u;
const FORMATTING_CHARACTERS = /[\s().-]/gu;

export const normalizeVerifiedPhone = (phoneNumber: string): string => {
  const normalized = phoneNumber.trim().replace(FORMATTING_CHARACTERS, '');

  if (!E164_PATTERN.test(normalized)) {
    throw new Error('Verified phone number is not valid E.164');
  }

  return normalized;
};
