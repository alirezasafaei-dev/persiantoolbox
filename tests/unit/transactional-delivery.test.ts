import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  read: vi.fn(),
  sendMail: vi.fn(),
  close: vi.fn(),
  transport: vi.fn(),
}));
vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, readFile: mocks.read, default: { ...actual, readFile: mocks.read } };
});
vi.mock('nodemailer', () => ({ default: { createTransport: mocks.transport } }));

import {
  sendPasswordRecoveryEmail,
  transactionalEmailAllowedFor,
} from '@/lib/server/transactional-email';
import { sendPhoneOtp, phoneOtpAllowedFor } from '@/lib/server/transactional-sms';

describe('transactional delivery boundaries', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('PT_EMAIL_DELIVERY_MODE', undefined);
    vi.stubEnv('PT_AUTH_DELIVERY_MODE', 'test');
    vi.stubEnv('PT_AUTH_TEST_EMAIL', 'fixture@example.invalid');
    vi.stubEnv('PT_AUTH_TEST_PHONE', '+989000000001');
    vi.stubEnv('PT_TRANSACTIONAL_EMAIL_PASSWORD_FILE', '/synthetic/email-password');
    vi.stubEnv('PT_KAVENEGAR_KEY_FILE', '/synthetic/sms-key');
    vi.stubEnv('PT_KAVENEGAR_TEMPLATE', 'fixture-template');
    mocks.transport.mockReturnValue({ sendMail: mocks.sendMail, close: mocks.close });
    mocks.sendMail.mockResolvedValue({ accepted: ['fixture@example.invalid'] });
  });

  it('enables account email independently while SMS stays restricted to the pilot', async () => {
    vi.stubEnv('PT_TRANSACTIONAL_EMAIL_ENABLED', 'true');
    vi.stubEnv('PT_EMAIL_DELIVERY_MODE', 'production');
    vi.stubEnv('PT_PHONE_OTP_ENABLED', 'true');
    mocks.read.mockResolvedValue('synthetic-app-credential');
    expect(transactionalEmailAllowedFor('other@example.invalid')).toBe(true);
    expect(phoneOtpAllowedFor('+989000000002')).toBe(false);
    await sendPasswordRecoveryEmail('other@example.invalid', 'synthetic-token');
    expect(mocks.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ to: { name: '', address: 'other@example.invalid' } }),
    );
    vi.stubEnv('PT_EMAIL_DELIVERY_MODE', 'test');
    expect(transactionalEmailAllowedFor('other@example.invalid')).toBe(false);
  });

  it('refuses address lists, display names and control characters before SMTP', async () => {
    vi.stubEnv('PT_TRANSACTIONAL_EMAIL_ENABLED', 'true');
    vi.stubEnv('PT_AUTH_DELIVERY_MODE', 'production');
    for (const recipient of [
      'a,b@example.invalid',
      'test<me@example.invalid>',
      'a\r\n@example.invalid',
      'a;b@example.invalid',
    ]) {
      expect(transactionalEmailAllowedFor(recipient)).toBe(false);
      await expect(sendPasswordRecoveryEmail(recipient, 'synthetic-token')).rejects.toThrow(
        'EMAIL_DESTINATION_NOT_APPROVED',
      );
    }
    expect(mocks.read).not.toHaveBeenCalled();
    expect(mocks.transport).not.toHaveBeenCalled();
  });

  it('keeps the approved test receiver and both channel switches independent', () => {
    vi.stubEnv('PT_TRANSACTIONAL_EMAIL_ENABLED', 'true');
    vi.stubEnv('PT_PHONE_OTP_ENABLED', 'false');
    vi.stubEnv('PT_EMAIL_DELIVERY_MODE', 'production');
    expect(transactionalEmailAllowedFor('one.name+test@example.invalid')).toBe(true);
    expect(transactionalEmailAllowedFor('a@sub.example.invalid')).toBe(true);
    expect(phoneOtpAllowedFor('+989000000001')).toBe(false);
    vi.stubEnv('PT_EMAIL_DELIVERY_MODE', 'unexpected');
    expect(transactionalEmailAllowedFor('other@example.invalid')).toBe(false);
    expect(transactionalEmailAllowedFor('fixture@example.invalid')).toBe(true);
    vi.stubEnv('PT_TRANSACTIONAL_EMAIL_ENABLED', 'false');
    expect(transactionalEmailAllowedFor('fixture@example.invalid')).toBe(false);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('allows only the approved pilot destinations at request time', () => {
    vi.stubEnv('PT_TRANSACTIONAL_EMAIL_ENABLED', 'true');
    vi.stubEnv('PT_PHONE_OTP_ENABLED', 'true');
    expect(transactionalEmailAllowedFor('fixture@example.invalid')).toBe(true);
    expect(transactionalEmailAllowedFor('other@example.invalid')).toBe(false);
    expect(phoneOtpAllowedFor('+989000000001')).toBe(true);
    expect(phoneOtpAllowedFor('+989000000002')).toBe(false);
    vi.stubEnv('PT_AUTH_DELIVERY_MODE', 'production');
    expect(transactionalEmailAllowedFor('other@example.invalid')).toBe(true);
    expect(phoneOtpAllowedFor('+989000000002')).toBe(true);
  });

  it('only attempts approved email delivery with TLS and never includes credentials in the message', async () => {
    vi.stubEnv('PT_TRANSACTIONAL_EMAIL_ENABLED', 'true');
    mocks.read.mockResolvedValue('synthetic-app-credential');
    await expect(
      sendPasswordRecoveryEmail('unauthorized@example.invalid', 'synthetic-token'),
    ).rejects.toThrow('EMAIL_DESTINATION_NOT_APPROVED');
    expect(mocks.transport).not.toHaveBeenCalled();
    await sendPasswordRecoveryEmail('fixture@example.invalid', 'synthetic-token');
    expect(mocks.transport).toHaveBeenCalledWith(
      expect.objectContaining({
        requireTLS: true,
        secure: false,
        port: 587,
        logger: false,
        debug: false,
      }),
    );
    const message = mocks.sendMail.mock.calls[0]?.[0];
    expect(message.text).toContain('/reset-password#token=synthetic-token');
    expect(JSON.stringify(message)).not.toContain('synthetic-app-credential');
    expect(mocks.close).toHaveBeenCalledOnce();
  });

  it('only attempts approved SMS delivery and checks provider acceptance', async () => {
    vi.stubEnv('PT_PHONE_OTP_ENABLED', 'true');
    mocks.read.mockResolvedValue('a'.repeat(64));
    const fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ return: { status: 200 }, entries: [{ messageid: 42, status: 5 }] }),
        ),
      );
    vi.stubGlobal('fetch', fetch);
    await expect(sendPhoneOtp('+989000000002', '123456')).rejects.toThrow(
      'SMS_DESTINATION_NOT_APPROVED',
    );
    expect(fetch).not.toHaveBeenCalled();
    await sendPhoneOtp('+989000000001', '123456');
    const request = fetch.mock.calls[0]?.[1];
    expect(request.method).toBe('POST');
    expect(request.body.get('receptor')).toBe('09000000001');
    expect(request.body.get('type')).toBe('sms');
    expect(request.body.get('template')).toBe('fixture-template');
    fetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ return: { status: 200 }, entries: [] })),
    );
    await expect(sendPhoneOtp('+989000000001', '123456')).rejects.toThrow('SMS_DELIVERY_FAILED');
  });
});
