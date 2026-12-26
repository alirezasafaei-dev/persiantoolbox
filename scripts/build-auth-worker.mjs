import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const tsupRequire = createRequire(require.resolve('tsup'));
const { build } = tsupRequire('esbuild');

await mkdir('.next/auth-worker', { recursive: true });
await build({
  entryPoints: ['scripts/process-password-recovery.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  outfile: '.next/auth-worker/worker.cjs',
  external: ['pg-native'],
  logLevel: 'warning',
});
