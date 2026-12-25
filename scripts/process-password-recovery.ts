import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { processSecurityEmail } from '../lib/server/security-email';
import { processPhoneChallenge } from '../lib/server/phone-otp';
import { processEmailIdentity } from '../lib/server/email-identity';
import { processPasswordRecovery } from '../lib/server/password-recovery-queue';

async function main() {
  const credentialDirectory = process.env['CREDENTIALS_DIRECTORY'];
  if (credentialDirectory) {
    // Provided by systemd at service startup; never included in the application build.
    process.env['DATABASE_URL'] = (
      await readFile(join(credentialDirectory, 'database-url'), 'utf8')
    ).trim();
    if (process.env['PT_TRANSACTIONAL_EMAIL_ENABLED'] === 'true') {
      process.env['PT_TRANSACTIONAL_EMAIL_PASSWORD_FILE'] = join(
        credentialDirectory,
        'email-password',
      );
    }
    if (process.env['PT_PHONE_OTP_ENABLED'] === 'true') {
      process.env['PT_KAVENEGAR_KEY_FILE'] = join(credentialDirectory, 'sms-api-key');
    }
  }
  for (let count = 0; count < 20; count++) {
    const changed = await processEmailIdentity();
    const recovered = await processPasswordRecovery();
    const phone = await processPhoneChallenge();
    const notice = await processSecurityEmail();
    if (!changed && !recovered && !phone && !notice) break;
  }
}
main()
  .then(() => process.exit(0))
  .catch(() => {
    // Do not log provider errors, addresses, or bearer credentials.
    process.stderr.write('Password recovery worker failed.\n');
    process.exit(1);
  });
