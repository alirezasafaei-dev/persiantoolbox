import { randomInt, randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it, vi } from 'vitest';

const mail = vi.hoisted(() => ({ reset: vi.fn(), identity: vi.fn() }));
const sms = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server/transactional-email', () => ({
  transactionalEmailEnabled: () => true,
  sendPasswordRecoveryEmail: mail.reset,
  sendIdentityEmail: mail.identity,
  sendSecurityEmail: vi.fn(),
}));
vi.mock('@/lib/server/transactional-sms', () => ({
  phoneOtpEnabled: () => true,
  sendPhoneOtp: sms,
}));
vi.mock('@/lib/server/redis', () => ({
  redisDel: vi.fn(),
  redisGet: vi.fn().mockResolvedValue('stale-cache'),
}));

import { query } from '@/lib/server/db';
import { redisDel } from '@/lib/server/redis';
import { hashPassword, verifyPassword } from '@/lib/server/passwords';
import { createSession, getSessionByToken } from '@/lib/server/sessions';
import { resetPassword, createPasswordResetToken } from '@/lib/server/password-reset';
import {
  enqueuePasswordRecovery,
  processPasswordRecovery,
} from '@/lib/server/password-recovery-queue';
import {
  enqueueEmailIdentity,
  processEmailIdentity,
  confirmEmailIdentity,
} from '@/lib/server/email-identity';
import {
  requestPhoneChallenge,
  processPhoneChallenge,
  verifyPhoneChallenge,
} from '@/lib/server/phone-otp';

const database = process.env['PT_AUTH_TEST_DATABASE_URL'];
const fixturePassword = 'FixturePass42!';
const otherPassword = 'FixtureChanged42!';
const email = () => `${randomUUID()}@example.invalid`;

async function fixtureUser(address = email()) {
  const id = randomUUID();
  const passwordHash = await hashPassword(fixturePassword);
  await query(
    "INSERT INTO users (id, email, password_hash, created_at, role) VALUES ($1, $2, $3, $4, 'user')",
    [id, address, passwordHash, Date.now()],
  );
  return { id, email: address, passwordHash };
}

describe.skipIf(!database)('account identity in isolated PostgreSQL', () => {
  beforeAll(async () => {
    const target = new URL(database!);
    if (
      !['localhost', '127.0.0.1'].includes(target.hostname) ||
      target.pathname !== '/pt_auth_synthetic'
    )
      throw new Error('Dedicated synthetic PostgreSQL required');
    process.env['DATABASE_URL'] = database!;
    await query('DELETE FROM password_reset_requests');
    await query('DELETE FROM identity_email_requests');
    await query('DELETE FROM phone_challenges');
  });

  it('creates only a hashed recovery challenge, revokes sessions and permits exactly one concurrent consumer', async () => {
    const user = await fixtureUser();
    const first = await createSession(user.id);
    const second = await createSession(user.id);
    await enqueuePasswordRecovery(user.email);
    expect(await processPasswordRecovery()).toBe(true);
    const token = mail.reset.mock.calls.at(-1)?.[1] as string;
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    const stored = await query('SELECT token_hash FROM password_resets WHERE user_id = $1', [
      user.id,
    ]);
    expect(stored.rows[0]?.['token_hash']).not.toBe(token);
    const results = await Promise.all([
      resetPassword(token, otherPassword),
      resetPassword(token, otherPassword),
    ]);
    expect(results.filter((result) => result.success)).toHaveLength(1);
    expect(await getSessionByToken(first.token)).toBeNull();
    expect(await getSessionByToken(second.token)).toBeNull();
    expect(redisDel).toHaveBeenCalledWith(`session:${first.token}`);
    expect(redisDel).toHaveBeenCalledWith(`session:${second.token}`);
    const row = await query<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = $1',
      [user.id],
    );
    expect(await verifyPassword(otherPassword, row.rows[0]!.password_hash)).toBe(true);
    await expect(createSession(user.id, user.passwordHash)).rejects.toThrow(
      'AUTH_CREDENTIAL_CHANGED',
    );
  });

  it('rejects expired tokens and never sends email for an unknown account', async () => {
    const user = await fixtureUser();
    const token = await createPasswordResetToken(user.id, user.email);
    await query('UPDATE password_resets SET expires_at = 0 WHERE user_id = $1', [user.id]);
    expect((await resetPassword(token!, otherPassword)).success).toBe(false);
    const count = mail.reset.mock.calls.length;
    await enqueuePasswordRecovery(email());
    expect(await processPasswordRecovery()).toBe(true);
    expect(mail.reset).toHaveBeenCalledTimes(count);
  });

  it('requires email proof plus the enrollment password before granting the gift once', async () => {
    const address = email();
    await enqueueEmailIdentity('register', address, await hashPassword(fixturePassword));
    expect((await query('SELECT id FROM users WHERE email = $1', [address])).rowCount).toBe(0);
    expect(await processEmailIdentity()).toBe(true);
    const token = mail.identity.mock.calls.at(-1)?.[1] as string;
    expect(await confirmEmailIdentity(token, otherPassword)).toBe(false);
    const results = await Promise.all([
      confirmEmailIdentity(token, fixturePassword),
      confirmEmailIdentity(token, fixturePassword),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const user = await query<{ id: string; email_verified_at: number }>(
      'SELECT id, email_verified_at FROM users WHERE email = $1',
      [address],
    );
    expect(user.rows[0]?.email_verified_at).toBeTruthy();
    expect(
      (
        await query("SELECT id FROM subscriptions WHERE user_id = $1 AND plan_id = 'trial'", [
          user.rows[0]!.id,
        ])
      ).rowCount,
    ).toBe(1);
  });

  it('preserves independent accounts but grants only one gift across confirmed Gmail aliases', async () => {
    const name = randomUUID().replaceAll('-', '');
    const addresses = [
      `${name}@gmail.com`,
      `${name.slice(0, 3)}.${name.slice(3)}+trial@googlemail.com`,
    ];
    for (const address of addresses) {
      await enqueueEmailIdentity('register', address, await hashPassword(fixturePassword));
      await processEmailIdentity();
      const challenge = mail.identity.mock.calls.at(-1)?.[1] as string;
      expect(await confirmEmailIdentity(challenge, fixturePassword)).toBe(true);
    }
    const result = await query('SELECT id FROM users WHERE email = ANY($1)', [addresses]);
    expect(result.rowCount).toBe(2);
    const gifts = await query(
      "SELECT s.id FROM subscriptions s JOIN users u ON u.id = s.user_id WHERE u.email = ANY($1) AND s.plan_id = 'trial'",
      [addresses],
    );
    expect(gifts.rowCount).toBe(1);
  });

  it('changes verified email on the same account only after proof and revokes sessions', async () => {
    const user = await fixtureUser();
    const session = await createSession(user.id);
    const replacement = email();
    await enqueueEmailIdentity('change', replacement, user.passwordHash, user.id);
    await processEmailIdentity();
    const token = mail.identity.mock.calls.at(-1)?.[1] as string;
    expect(
      (await query('SELECT email FROM users WHERE id = $1', [user.id])).rows[0]?.['email'],
    ).toBe(user.email);
    expect(await confirmEmailIdentity(token, fixturePassword)).toBe(true);
    expect(
      (await query('SELECT email FROM users WHERE id = $1', [user.id])).rows[0]?.['email'],
    ).toBe(replacement);
    expect(await getSessionByToken(session.token)).toBeNull();
  });

  it('attaches phone to the existing account; rejects wrong attempts and consumes a code once', async () => {
    const user = await fixtureUser();
    const phone = `+98900${String(randomInt(0, 10000000)).padStart(7, '0')}`;
    const id = await requestPhoneChallenge('attach', phone, user);
    await processPhoneChallenge();
    const code = sms.mock.calls.at(-1)?.[1] as string;
    const stored = await query('SELECT code_hash FROM phone_challenges WHERE id = $1', [id]);
    expect(stored.rows[0]?.['code_hash']).not.toBe(code);
    expect(await verifyPhoneChallenge(id, code, 'attach', randomUUID())).toBeNull();
    expect(
      await verifyPhoneChallenge(id, code === '000000' ? '111111' : '000000', 'attach', user.id),
    ).toBeNull();
    expect(await verifyPhoneChallenge(id, code, 'attach', user.id)).toMatchObject({ id: user.id });
    expect(await verifyPhoneChallenge(id, code, 'attach', user.id)).toBeNull();
    const other = await fixtureUser();
    const collision = await requestPhoneChallenge('attach', phone, other);
    const count = sms.mock.calls.length;
    expect(await processPhoneChallenge()).toBe(true);
    expect(sms.mock.calls.length).toBe(count);
    expect(await verifyPhoneChallenge(collision, code, 'attach', other.id)).toBeNull();
    const login = await requestPhoneChallenge('login', phone);
    await processPhoneChallenge();
    const loginCode = sms.mock.calls.at(-1)?.[1] as string;
    const concurrent = await Promise.all([
      verifyPhoneChallenge(login, loginCode, 'login'),
      verifyPhoneChallenge(login, loginCode, 'login'),
    ]);
    expect(concurrent.filter(Boolean)).toHaveLength(1);
    expect(
      (await query('SELECT id FROM users WHERE verified_phone = $1', [phone])).rows[0]?.['id'],
    ).toBe(user.id);
  });
});
