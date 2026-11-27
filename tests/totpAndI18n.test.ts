import { afterEach, describe, expect, it } from 'vitest';
import {
  buildOtpAuthUrl,
  decryptTotpSecret,
  encryptTotpSecret,
  generateBackupCodes,
  generateTotpSecret,
  generateTotpToken,
  generateTotpTokenForStep,
  matchAndConsumeBackupCode,
  verifyTotpCode,
} from '../server/services/auth/totpService';
import { AR_TRANSLATIONS } from '../src/i18n/ar';
import { EN_TRANSLATIONS } from '../src/i18n/en';

// RFC 6238 Appendix B test seed for SHA-1 ("12345678901234567890" -> Base32 GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ)
const RFC6238_SHA1_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

describe('T4.4 RFC 6238 TOTP & Secret Encryption', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevTotpKey = process.env.TOTP_ENCRYPTION_KEY;

  afterEach(() => {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;

    if (prevTotpKey === undefined) delete process.env.TOTP_ENCRYPTION_KEY;
    else process.env.TOTP_ENCRYPTION_KEY = prevTotpKey;
  });

  it('matches official RFC 6238 SHA-1 6-digit reference tokens at fixed timestamps', () => {
    // 59s -> step 1 => 287082, 1111111109s -> step 37037036 => 081804
    expect(generateTotpToken(RFC6238_SHA1_SECRET, 59_000, 30)).toBe('287082');
    expect(generateTotpToken(RFC6238_SHA1_SECRET, 1_111_111_109_000, 30)).toBe('081804');
    expect(generateTotpToken(RFC6238_SHA1_SECRET, 1_234_567_890_000, 30)).toBe('005924');
  });

  it('verifies ±1 step tolerance, rejects ±2 steps, malformed input, and strict step replay', () => {
    const secret = generateTotpSecret();
    const fixedMs = 1_760_000_000_000;
    const baseStep = Math.floor(fixedMs / 1000 / 30);

    const prevToken = generateTotpTokenForStep(secret, baseStep - 1);
    const currToken = generateTotpTokenForStep(secret, baseStep);
    const nextToken = generateTotpTokenForStep(secret, baseStep + 1);
    const farPastToken = generateTotpTokenForStep(secret, baseStep - 2);

    expect(verifyTotpCode(secret, prevToken, null, fixedMs)).toEqual({
      valid: true,
      matchedStep: baseStep - 1,
      replayRejected: false,
    });
    expect(verifyTotpCode(secret, currToken, null, fixedMs)).toEqual({
      valid: true,
      matchedStep: baseStep,
      replayRejected: false,
    });
    expect(verifyTotpCode(secret, nextToken, null, fixedMs)).toEqual({
      valid: true,
      matchedStep: baseStep + 1,
      replayRejected: false,
    });
    expect(verifyTotpCode(secret, farPastToken, null, fixedMs)).toEqual({
      valid: false,
      matchedStep: null,
      replayRejected: false,
    });
    expect(verifyTotpCode(secret, '12ab56', null, fixedMs)).toEqual({
      valid: false,
      matchedStep: null,
      replayRejected: false,
    });

    // Strict anti-replay: step <= lastUsedStep must be rejected
    expect(verifyTotpCode(secret, currToken, baseStep, fixedMs)).toEqual({
      valid: false,
      matchedStep: null,
      replayRejected: true,
    });
    expect(verifyTotpCode(secret, prevToken, baseStep, fixedMs)).toEqual({
      valid: false,
      matchedStep: null,
      replayRejected: true,
    });
  });

  it('encrypts secrets with AES-256-GCM and consumes single-use XXXX-XXXX backup codes', () => {
    const rawSecret = generateTotpSecret();
    const encrypted = encryptTotpSecret(rawSecret);
    expect(encrypted.startsWith('v1:')).toBe(true);
    expect(encrypted).not.toContain(rawSecret);
    expect(decryptTotpSecret(encrypted)).toBe(rawSecret);

    const otpUrl = buildOtpAuthUrl('admin@shams', rawSecret);
    expect(otpUrl.startsWith('otpauth://totp/')).toBe(true);
    expect(otpUrl).toContain(`secret=${rawSecret}`);

    const { codes, hashes } = generateBackupCodes();
    expect(codes).toHaveLength(8);
    expect(hashes).toHaveLength(8);
    expect(codes[0]).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);

    const firstUse = matchAndConsumeBackupCode(codes[0].toLowerCase().replace('-', ' '), hashes);
    expect(firstUse.matched).toBe(true);
    expect(firstUse.remainingHashes).toHaveLength(7);

    const secondUse = matchAndConsumeBackupCode(codes[0], firstUse.remainingHashes);
    expect(secondUse.matched).toBe(false);
    expect(secondUse.remainingHashes).toHaveLength(7);
  });

  it('fails closed in production when TOTP_ENCRYPTION_KEY is missing', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.TOTP_ENCRYPTION_KEY;
    expect(() => encryptTotpSecret(RFC6238_SHA1_SECRET)).toThrow(/TOTP_ENCRYPTION_KEY/);
  });
});

describe('T4.4 AR/EN i18n Dictionary Parity', () => {
  it('contains identical non-empty keys across Arabic and English dictionaries', () => {
    const arKeys = Object.keys(AR_TRANSLATIONS).sort();
    const enKeys = Object.keys(EN_TRANSLATIONS).sort();
    expect(arKeys.length).toBeGreaterThan(35);
    expect(arKeys).toEqual(enKeys);

    for (const key of arKeys) {
      const k = key as keyof typeof AR_TRANSLATIONS;
      expect(AR_TRANSLATIONS[k].trim().length, `Empty AR value for ${key}`).toBeGreaterThan(0);
      expect(EN_TRANSLATIONS[k].trim().length, `Empty EN value for ${key}`).toBeGreaterThan(0);
    }
  });
});
