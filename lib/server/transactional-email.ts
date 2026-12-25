import { readFile } from 'node:fs/promises';
import nodemailer from 'nodemailer';

export function transactionalEmailEnabled(): boolean {
  return process.env['PT_TRANSACTIONAL_EMAIL_ENABLED'] === 'true';
}

export function transactionalEmailAllowedFor(email: string): boolean {
  return (
    transactionalEmailEnabled() &&
    (process.env['PT_AUTH_DELIVERY_MODE'] === 'production' ||
      email === process.env['PT_AUTH_TEST_EMAIL'])
  );
}

async function sendTransactionalEmail(email: string, subject: string, text: string): Promise<void> {
  if (!transactionalEmailEnabled()) {
    throw new Error('EMAIL_DISABLED');
  }
  if (
    process.env['PT_AUTH_DELIVERY_MODE'] !== 'production' &&
    email !== process.env['PT_AUTH_TEST_EMAIL']
  ) {
    throw new Error('EMAIL_DESTINATION_NOT_APPROVED');
  }
  const credentialPath = process.env['PT_TRANSACTIONAL_EMAIL_PASSWORD_FILE'];
  if (!credentialPath) {
    throw new Error('EMAIL_CREDENTIAL_UNAVAILABLE');
  }
  const password = (await readFile(credentialPath, 'utf8')).trim();
  if (!password) {
    throw new Error('EMAIL_CREDENTIAL_UNAVAILABLE');
  }

  const sender = 'persiantoolbox@gmail.com';
  const transport = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    requireTLS: true,
    auth: { user: sender, pass: password },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    logger: false,
    debug: false,
  });
  try {
    const result = await transport.sendMail({
      from: { name: 'جعبه ابزار فارسی', address: sender },
      to: email,
      subject,
      text,
    });
    if (!result.accepted.length) {
      throw new Error('EMAIL_DELIVERY_FAILED');
    }
  } finally {
    transport.close();
  }
}

export async function sendPasswordRecoveryEmail(email: string, token: string): Promise<void> {
  const link = `https://persiantoolbox.ir/reset-password#token=${token}`;
  await sendTransactionalEmail(
    email,
    'بازیابی رمز عبور جعبه ابزار فارسی',
    `برای تعیین رمز جدید تا ۳۰ دقیقه از این لینک استفاده کنید:\n${link}\nاگر این درخواست از طرف شما نیست، این پیام را نادیده بگیرید.`,
  );
}

export async function sendIdentityEmail(
  email: string,
  token: string,
  purpose: 'register' | 'change',
): Promise<void> {
  const link = `https://persiantoolbox.ir/verify-email#token=${token}`;
  const subject =
    purpose === 'register'
      ? 'تأیید ثبت‌نام جعبه ابزار فارسی'
      : 'تأیید تغییر ایمیل جعبه ابزار فارسی';
  await sendTransactionalEmail(
    email,
    subject,
    `برای تأیید مالکیت ایمیل تا ۳۰ دقیقه از این لینک استفاده کنید و رمز عبور خود را وارد کنید:\n${link}\nاگر این درخواست از طرف شما نیست، آن را نادیده بگیرید.`,
  );
}

export async function sendSecurityEmail(
  email: string,
  kind: 'password' | 'email' | 'phone' | 'sessions' | 'test',
): Promise<void> {
  if (kind === 'test' && email !== process.env['PT_AUTH_TEST_EMAIL']) {
    throw new Error('EMAIL_DESTINATION_NOT_APPROVED');
  }
  const descriptions = {
    password: 'رمز عبور تغییر کرد.',
    email: 'ایمیل حساب تأیید یا تغییر کرد.',
    phone: 'شماره موبایل حساب تأیید یا تغییر کرد.',
    sessions: 'نشست‌های حساب بسته شدند.',
    test: 'این پیام آزمایشی سرویس ایمیل جعبه ابزار فارسی است.',
  };
  await sendTransactionalEmail(
    email,
    kind === 'test' ? 'آزمون ایمیل جعبه ابزار فارسی' : 'اعلان امنیتی جعبه ابزار فارسی',
    descriptions[kind] +
      (kind === 'test' ? '' : '\nاگر این تغییر از طرف شما نیست، به بخش پشتیبانی سایت مراجعه کنید.'),
  );
}
