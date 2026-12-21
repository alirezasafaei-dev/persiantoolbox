#!/usr/bin/env node

// Run with node scripts/generate-vapid-keys.mjs. Move the output into your
// secret store before configuring the server. Never paste it into logs or Git.
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import webpush from 'web-push';

export function saveVapidKeys(home = homedir()) {
  try {
    const directory = join(home, '.persiantoolbox');
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const keys = webpush.generateVAPIDKeys();
    const settings = [
      'VAPID_PUBLIC_KEY="' + keys.publicKey + '"',
      'VAPID_PRIVATE_KEY="' + keys.privateKey + '"',
      'VAPID_EMAIL="mailto:admin@persiantoolbox.ir"',
      '',
    ];
    writeFileSync(join(directory, 'vapid.env'), settings.join('\n'), { flag: 'wx', mode: 0o600 });
    console.log('کلیدها در پوشهٔ شخصی شما در .persiantoolbox/vapid.env ذخیره شدند.');
    return 0;
  } catch {
    console.error('ذخیرهٔ کلیدها ممکن نشد. وجود فایل قبلی و مجوز نوشتن را بررسی کنید.');
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = saveVapidKeys();
}
