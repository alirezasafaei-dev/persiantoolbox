import { readFile } from 'node:fs/promises';

export function phoneOtpEnabled(): boolean {
  return process.env['PT_PHONE_OTP_ENABLED'] === 'true';
}

export function phoneOtpAllowedFor(phone: string): boolean {
  return (
    phoneOtpEnabled() &&
    (process.env['PT_AUTH_DELIVERY_MODE'] === 'production' ||
      phone === process.env['PT_AUTH_TEST_PHONE'])
  );
}

export async function sendPhoneOtp(phone: string, otp: string): Promise<void> {
  if (!phoneOtpEnabled()) {
    throw new Error('SMS_DISABLED');
  }
  if (
    process.env['PT_AUTH_DELIVERY_MODE'] !== 'production' &&
    phone !== process.env['PT_AUTH_TEST_PHONE']
  ) {
    throw new Error('SMS_DESTINATION_NOT_APPROVED');
  }
  const keyPath = process.env['PT_KAVENEGAR_KEY_FILE'];
  const template = process.env['PT_KAVENEGAR_TEMPLATE'];
  if (!keyPath || !template || !/^[a-zA-Z][a-zA-Z0-9-]{0,63}$/.test(template)) {
    throw new Error('SMS_NOT_CONFIGURED');
  }
  const key = (await readFile(keyPath, 'utf8')).trim();
  if (!/^[a-fA-F0-9]{32,128}$/.test(key)) {
    throw new Error('SMS_NOT_CONFIGURED');
  }
  const endpoint = `https://api.kavenegar.com/v1/${key}/verify/lookup.json`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      receptor: `0${phone.slice(3)}`,
      token: otp,
      template,
      type: 'sms',
    }),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  const result = (await response.json()) as {
    return?: { status?: number };
    entries?: Array<{ messageid?: number; status?: number }>;
  };
  if (
    !response.ok ||
    result.return?.status !== 200 ||
    result.entries?.length !== 1 ||
    !Number.isSafeInteger(result.entries[0]?.messageid) ||
    (result.entries[0]?.messageid ?? 0) <= 0 ||
    ![1, 2, 4, 5, 10].includes(result.entries[0]?.status ?? 0)
  ) {
    throw new Error('SMS_DELIVERY_FAILED');
  }
}
