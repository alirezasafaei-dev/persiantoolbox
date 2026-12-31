import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function workflowSource(): string {
  return readFileSync(resolve(process.cwd(), '.github/workflows/deploy-production.yml'), 'utf8');
}

describe('production deployment workflow contract', () => {
  it('exposes the one-time legacy cache bootstrap as a fail-default input', () => {
    const source = workflowSource();

    expect(source).toContain('allow_legacy_cache_bootstrap:');
    expect(source).toContain(
      'description: One-time migration only; skip current legacy cache headers before switching',
    );
    expect(source).toMatch(
      /allow_legacy_cache_bootstrap:[\s\S]*?default: 'false'[\s\S]*?options: \['false', 'true'\]/,
    );
  });

  it('passes the dispatch input to the canonical wrapper environment', () => {
    const source = workflowSource();

    expect(source).toContain(
      "ALLOW_LEGACY_CACHE_BOOTSTRAP: ${{ github.event.inputs.allow_legacy_cache_bootstrap || 'false' }}",
    );
    expect(source).toContain('bash deploy-blue-green.sh');
    expect(source).toContain('DEPLOY_BASE_DIR: /home/ubuntu/persiantoolbox-blue-green');
    expect(source).toContain(
      "CURRENT_PRODUCTION_SHA: ${{ github.event.inputs.current_production_sha || '' }}",
    );
  });

  it('keeps migration and recovery controls independent and disabled by default', () => {
    const source = workflowSource();

    expect(source).toMatch(
      /allow_recovery_deploy:[\s\S]*?default: 'false'[\s\S]*?allow_legacy_cache_bootstrap:/,
    );
    expect(source).toContain(
      "ALLOW_RECOVERY_DEPLOY: ${{ github.event.inputs.allow_recovery_deploy || 'false' }}",
    );
    expect(source).toContain(
      "RUN_MIGRATIONS: ${{ github.event.inputs.run_migrations || 'false' }}",
    );
  });

  it('bounds the runner connection and backup independently before any release step', () => {
    const source = workflowSource();
    const setup = source.slice(
      source.indexOf('- name: Configure SSH'),
      source.indexOf('- name: Check production release disk space'),
    );
    const backup = source.slice(
      source.indexOf('- name: Create fresh production database backup'),
      source.indexOf('- name: Upload optional canonical environment'),
    );
    expect(setup).toContain('~/.ssh/config');
    for (const option of [
      'BatchMode yes',
      'ConnectTimeout 20',
      'ConnectionAttempts 2',
      'ServerAliveInterval 15',
      'ServerAliveCountMax 4',
      'StrictHostKeyChecking yes',
    ]) {
      expect(setup).toContain(option);
    }
    expect(setup).not.toContain('|| true');
    expect(backup).toContain('timeout-minutes: 8');
    expect(backup).toContain('timeout --kill-after=15s 5m bash -s --');
    expect(backup).not.toMatch(/continue-on-error|\|\| true/);
    expect(backup).toContain('backup transport');
    const script = readFileSync(
      resolve(process.cwd(), 'scripts/deploy/create-production-backup.sh'),
      'utf8',
    );
    expect(script).toContain('pg_dump --no-password --lock-wait-timeout=30s');
    expect(script).toContain('PGCONNECT_TIMEOUT=15');
    expect(script).toContain('remote backup started');
    expect(script).toContain('gzip -t "$tmp_file"');
    expect(script.indexOf('gzip -t')).toBeLessThan(script.indexOf('mv "$tmp_file"'));
  });

  it('keeps the checkout clean before invoking the canonical deploy wrapper', () => {
    const source = workflowSource();
    const metadataStep = source.slice(
      source.indexOf('- name: Compute immutable release metadata'),
      source.indexOf('- name: Setup Node'),
    );

    expect(metadataStep).toContain('echo "release_sha=$RELEASE_SHA" >> "$GITHUB_OUTPUT"');
    expect(metadataStep).not.toContain('> .git-revision');
    expect(source).toContain('bash deploy-blue-green.sh');
  });
});
