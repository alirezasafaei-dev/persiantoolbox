import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function source(path: string): string {
  return readFileSync(join(process.cwd(), path), 'utf8');
}

const shellScripts = [
  'deploy-blue-green.sh',
  'deploy-vps-auto.sh',
  'auto-deploy.sh',
  'deploy-interactive.sh',
  'ops/deploy/deploy.sh',
  'ops/deploy/deploy-production-blue-green.sh',
  'ops/deploy/rollback.sh',
  'scripts/deploy/assert-production-safety.sh',
  'scripts/deploy/bootstrap-production-layout.sh',
  'scripts/deploy/check-production-disk-space.sh',
  'scripts/deploy/post-deploy-verify.sh',
  'scripts/deploy/provision-static-asset-store.sh',
  'scripts/deploy/sync-retained-static-assets.sh',
  'scripts/deploy/verify-release-assets.sh',
  'scripts/deploy/reconcile-font-routing.sh',
];

describe('production deployment safety contracts', () => {
  it.each(shellScripts)('keeps %s syntactically valid', (path) => {
    expect(() => execFileSync('bash', ['-n', path], { stdio: 'pipe' })).not.toThrow();
  });

  it('gives the runner-side release checks the same heap as deploy-gate lint and build', () => {
    const gate = source('.github/workflows/deploy-gate.yml');
    const workflow = source('.github/workflows/deploy-production.yml');
    const step = workflow.split('id: deploy_vps')[1]?.split('\n      - name:')[0];
    const heap = 'NODE_OPTIONS: --max-old-space-size=4096';

    for (const command of ['lint', 'build']) {
      expect(gate).toContain(`run: pnpm ${command}\n        env:\n          ${heap}`);
    }
    expect(step).toContain(`\n          ${heap}\n`);
    expect(step).toContain('bash deploy-blue-green.sh');
  });

  it.each([
    ['153600', 1, '150 MiB available, 4096 MiB required'],
    ['4194303', 1, '4095 MiB available, 4096 MiB required'],
    ['4194304', 0, '4096 MiB available on the release filesystem'],
    ['unknown', 1, 'could not determine available disk space'],
  ] as const)('checks the production disk with %s available KiB', (available, status, message) => {
    const result = spawnSync('bash', ['-s', '--', available], {
      encoding: 'utf8',
      input: `df() {
          if [[ "$*" != '-Pk -- .' ]]; then
            printf 'Unexpected df arguments: <%s>\\n' "$@" >&2
            return 42
          fi
          printf 'Filesystem 1024-blocks Used Available Capacity Mounted on\\n'
          printf 'fixture 8388608 4194304 %s 50%% /\\n' "$DISK_FIXTURE_KIB"
        }
        export -f df
        export DISK_FIXTURE_KIB="$1"
        bash scripts/deploy/check-production-disk-space.sh ./missing/build-path\n`,
    });
    expect(result.error).toBeUndefined();
    expect(result.status, result.stderr).toBe(status);
    expect(result.stdout + result.stderr).toContain(message);
  });

  it('checks the release filesystem under the lock before writing a release', () => {
    const engine = source('ops/deploy/deploy-production-blue-green.sh');
    const lock = engine.indexOf('flock -n 9');
    const check = engine.indexOf(
      'bash "$SOURCE_DIR/scripts/deploy/check-production-disk-space.sh" "$RELEASES_DIR"',
    );
    expect(lock).toBeGreaterThan(-1);
    expect(check).toBeGreaterThan(lock);
    expect(engine.indexOf('mkdir -p "$RELEASE_DIR"')).toBeGreaterThan(check);
    expect(engine.indexOf('rsync -a --delete')).toBeGreaterThan(check);
    expect(engine.indexOf('pnpm install --frozen-lockfile')).toBeGreaterThan(check);
  });

  it('routes every production deployment through the canonical blue-green engine', () => {
    const manual = source('deploy-blue-green.sh');
    const generic = source('ops/deploy/deploy.sh');
    const workflow = source('.github/workflows/deploy-production.yml');

    expect(manual).toContain('PRODUCTION_DEPLOY_SHA');
    expect(manual).toContain('deploy-production-blue-green.sh');
    expect(generic).toContain('if [[ "$ENVIRONMENT" == "production" ]]');
    expect(generic).toContain('exec "$PROD_SCRIPT"');
    expect(workflow).toContain('Atomic blue-green deploy on VPS');
    expect(workflow).toContain('deploy-production-blue-green.sh');
    expect(workflow).not.toContain("LOCAL_BASE='http://127.0.0.1:3000'");
  });

  it('retires every legacy in-place production entrypoint', () => {
    for (const path of ['deploy-vps-auto.sh', 'auto-deploy.sh', 'deploy-interactive.sh']) {
      const script = source(path);
      expect(script).toContain('deploy-blue-green.sh');
      expect(script).not.toContain('pm2 delete');
      expect(script).not.toContain('StrictHostKeyChecking=no');
    }

    expect(source('deploy.py')).toContain('deploy-blue-green.sh');
    expect(source('scripts/automation/automation/deploy.py')).toContain('deploy-blue-green.sh');
  });

  it('bootstraps canonical deployment state from the observed live runtime', () => {
    const manual = source('deploy-blue-green.sh');
    const bootstrap = source('scripts/deploy/bootstrap-production-layout.sh');

    expect(manual).toContain('/home/ubuntu/persiantoolbox-blue-green');
    expect(manual).toContain('bootstrap-production-layout.sh');
    expect(manual).toContain('PRODUCTION_CURRENT_SHA');
    expect(manual).toContain('bootstrap-current.env');
    expect(manual).not.toContain("test -f '$REMOTE_ENV_FILE'");

    expect(bootstrap).toContain('pm2 jlist');
    expect(bootstrap).toContain('--expected-current-sha');
    expect(bootstrap).toContain('live runtime has no immutable identity');
    expect(bootstrap).toContain('RELEASE_GIT_SHA=$EXPECTED_CURRENT_SHA');
    expect(bootstrap).toContain('abbreviated live commit requires an exact expected current SHA');
    expect(bootstrap).toContain(
      'abbreviated live commit does not match immutable release metadata',
    );
    expect(bootstrap).toContain('pm2 restart "$CURRENT_RELEASE/ecosystem.config.js"');
    expect(bootstrap).toContain('bootstrap-current.env');
    expect(bootstrap).not.toContain('cat "$ENV_FILE"');
  });

  it('runs local smoke against the standalone server artifact', () => {
    const smoke = source('scripts/quality/run-local-smoke.mjs');

    expect(smoke).toContain("resolve(rootDir, '.next/standalone')");
    expect(smoke).toContain('prepareStandaloneRuntime');
    expect(smoke).toContain('RELEASE_GIT_SHA: releaseSha');
    expect(smoke).toContain('spawn(process.execPath, [serverPath]');
    expect(smoke).not.toContain("[nextBin, 'start']");
  });

  it('refuses production traffic switching until static routing is release-safe', () => {
    const deploy = source('ops/deploy/deploy-production-blue-green.sh');
    const provision = source('scripts/deploy/provision-static-asset-store.sh');

    expect(deploy).toContain('/etc/nginx/.persiantoolbox-static-safe');
    expect(deploy).toContain('persiantoolbox-shared-assets');
    expect(deploy).toContain(
      'sudo rsync -a "$RELEASE_DIR/.next/standalone/.next/static/" "$STATIC_STORE/"',
    );
    expect(deploy).not.toContain('rsync -a --delete "$RELEASE_DIR/.next/standalone/.next/static/"');
    expect(provision).toContain('alias $STATIC_STORE/;');
    expect(provision).toContain('persiantoolbox-static-safe');
    expect(provision).toContain('restore_nginx');
    expect(provision).toContain('readlink -f "$file"');
  });

  it('verifies the candidate before switching and every public asset after switching', () => {
    const deploy = source('ops/deploy/deploy-production-blue-green.sh');
    const verifier = source('scripts/deploy/verify-release-assets.sh');

    expect(deploy).toContain('http://127.0.0.1:$NEW_PORT');
    expect(deploy).toContain(
      'bash "$RELEASE_DIR/scripts/deploy/verify-release-assets.sh" "$BASE_URL"',
    );
    expect(deploy).toContain('sleep 5');
    expect(verifier).toContain('CSS_COUNT');
    expect(verifier).toContain('JS_COUNT');
    expect(verifier).toContain('content_type');
    expect(verifier).toContain('PAGES=("/" "/blog" "/pricing" "/tools" "/salary")');
    expect(verifier).toContain('unsafe HTML cache policy');
    expect(verifier).toContain('done < "$ASSET_LIST"');
    expect(verifier).toContain('no-store');
    expect(verifier).toContain('max-age=0');
    expect(verifier).toContain('s-maxage=');
  });

  it('clears only the known inactive legacy process from the candidate port', () => {
    const manual = source('deploy-blue-green.sh');
    const deploy = source('ops/deploy/deploy-production-blue-green.sh');

    expect(deploy).toContain('LEGACY_PROCESS="persiantoolbox"');
    expect(deploy).toContain('"$CURRENT_PROCESS" != "$LEGACY_PROCESS"');
    expect(deploy).toContain('legacy_process_pids "$LEGACY_PROCESS"');
    expect(deploy).toContain('canonical_process_pids "$NEW_PROCESS"');
    expect(deploy).toContain('candidate_port_pids "$NEW_PORT"');
    expect(deploy).toContain('sudo ss -H -ltnp');
    expect(deploy).toContain('process_to_stop="$NEW_PROCESS"');
    expect(deploy).toContain('process_to_stop="$LEGACY_PROCESS"');
    expect(deploy).toContain('pm2 stop "$process_to_stop"');
    expect(deploy).toContain('unexpected process owns candidate port');
    expect(deploy).toContain('candidate port remains occupied');
    expect(deploy).toContain('cannot inspect candidate port');
    expect(deploy).not.toContain('pm2 delete "$LEGACY_PROCESS"');
    expect(manual).toContain('deploy-guard --check');
    expect(manual).not.toContain('deploy-guard --guard');
    expect(manual).not.toContain('deploy-guard --unlock');
    expect(manual).toContain('flock -n 9');
    expect(deploy).toContain('flock -n 9');
    expect(deploy).toContain('readlink -f "/proc/$$/fd/9"');
    expect(deploy).toContain('[[ -z "$listeners" ]] && return 0');
  });

  it('keeps the canonical green slot on the dedicated production port', () => {
    const deploy = source('ops/deploy/deploy-production-blue-green.sh');
    const bootstrap = source('scripts/deploy/bootstrap-production-layout.sh');
    const rollback = source('ops/deploy/rollback.sh');
    const audit = source('scripts/deploy/assert-production-safety.sh');
    const workflow = source('.github/workflows/deploy-production.yml');
    const monitor = source('health-monitor.sh');
    const rehearsal = source('scripts/ops/rollback-rehearsal.sh');
    const history = source('scripts/ops/release-history.sh');

    for (const script of [deploy, bootstrap]) {
      expect(script).toContain('GREEN_PORT=3004');
      expect(script).not.toContain('GREEN_PORT=3003');
      expect(script).not.toContain('(3000|3003)');
    }
    expect(rollback).toContain('"3000" || "$PREVIOUS_PORT" == "3004"');
    expect(audit).toContain('^(3000|3004)$');
    expect(workflow).toContain('[[ "$ACTIVE_PORT" == \'3000\' || "$ACTIVE_PORT" == \'3004\' ]]');
    expect(monitor).toContain('3004) echo "persiantoolbox-green"');
    expect(rehearsal).toContain('GREEN_PORT=3004');
    expect(history).toContain('"$ACTIVE_PORT" == "3004"');
  });

  it('keeps enough PM2 memory headroom to avoid the observed production restart loop', () => {
    const ecosystem = source('ecosystem.config.js');
    expect(ecosystem).toContain("max_memory_restart: '2G'");
    expect(ecosystem).not.toContain("max_memory_restart: '1G'");
  });

  it('allows recovery only as an explicit current-release health exception', () => {
    const manual = source('deploy-blue-green.sh');
    const deploy = source('ops/deploy/deploy-production-blue-green.sh');
    const workflow = source('.github/workflows/deploy-production.yml');
    const verifier = source('scripts/deploy/verify-release-assets.sh');

    expect(manual).toContain('ALLOW_RECOVERY_DEPLOY');
    expect(workflow).toContain('allow_recovery_deploy');
    expect(workflow).toContain("default: 'false'");
    expect(deploy).toContain('CURRENT_VERIFY_HEALTH=false');
    expect(deploy).toContain('candidate did not become healthy');
    expect(verifier).toContain('VERIFY_HEALTH="${VERIFY_HEALTH:-true}"');
    expect(deploy).not.toContain('VERIFY_HEALTH=false bash "$RELEASE_DIR');
  });

  it('rolls back every post-switch failure and can restart a stopped previous slot', () => {
    const deploy = source('ops/deploy/deploy-production-blue-green.sh');
    const rollback = source('ops/deploy/rollback.sh');
    const workflow = source('.github/workflows/deploy-production.yml');

    expect(deploy).toContain('trap on_error ERR INT TERM');
    expect(deploy).toContain('sudo install -m 644 "$UPSTREAM_BACKUP" "$UPSTREAM_FILE"');
    expect(deploy).toContain('Keep both slots running');
    expect(deploy).not.toContain('pm2 delete "$CURRENT_PROCESS"');
    expect(rollback).toContain('production-current.env');
    expect(rollback).toContain('restarting stopped previous slot');
    expect(rollback).toContain('PERSIANTOOLBOX_APP_DIR="$PREVIOUS_RELEASE"');
    expect(rollback).not.toContain('pm2 delete "$APP_NAME"');
    expect(workflow).toContain('Roll back to recorded previous slot on any post-switch failure');
  });

  it('prevents stale HTML and service-worker navigation across releases', () => {
    const proxy = source('proxy.ts');
    const worker = source('public/sw.js');

    expect(proxy).toContain('private, no-store, no-cache, must-revalidate, max-age=0');
    expect(proxy).toContain("response.headers.set('CDN-Cache-Control', 'no-store')");
    expect(proxy).toContain('PRIVATE_PATHS');
    expect(proxy).toContain('PRIVATE_CACHE_CONTROL');
    expect(proxy).toContain('PUBLIC_CACHE_CONTROL');
    expect(worker).toContain('navigationNetworkOnly');
    expect(worker).toContain("fetch(request, { cache: 'no-store' })");
    expect(worker).not.toContain('navigationNetworkFirst');
  });

  it('keeps immutable assets for retained releases', () => {
    const manual = source('deploy-blue-green.sh');
    const retention = source('scripts/deploy/sync-retained-static-assets.sh');
    const audit = source('scripts/deploy/assert-production-safety.sh');

    expect(manual).toContain('sync-retained-static-assets.sh');
    expect(retention).toContain('/home/ubuntu/persiantoolbox-releases');
    expect(retention).toContain('rsync -a "$static_dir/" "$STATIC_STORE/"');
    expect(retention).not.toContain('rsync -a --delete');
    expect(audit).toContain('assert_manifest_in_store "$PREVIOUS_RELEASE"');
  });

  it('does not delete historical releases during the authorized production path', () => {
    const manual = source('deploy-blue-green.sh');
    const deploy = source('ops/deploy/deploy-production-blue-green.sh');

    expect(manual).toContain('--keep-releases 0');
    expect(deploy).toContain('KEEP_RELEASES > 0');
  });

  it('accepts detached HEAD when the checked-out SHA matches origin/main', () => {
    const source = readFileSync(resolve(process.cwd(), 'deploy-blue-green.sh'), 'utf8');

    const branchCheck = source.slice(
      source.indexOf('RELEASE_BRANCH="$(git rev-parse --abbrev-ref HEAD)"'),
      source.indexOf('for command in pnpm rsync ssh git; do'),
    );

    expect(branchCheck).toContain('RELEASE_BRANCH');
    expect(branchCheck).toContain('origin/main');
    expect(branchCheck).toContain('detached HEAD does not match origin/main');
    expect(branchCheck).toContain('production deploys must originate from main');
    expect(branchCheck).toContain('== "HEAD"');
    expect(branchCheck).toContain('"$RELEASE_SHA" != "$MAIN_ON_ORIGIN"');
    expect(branchCheck).toContain('elif');
  });

  it('rejects production completion without exact identity and both live slots', () => {
    const manual = source('deploy-blue-green.sh');
    const audit = source('scripts/deploy/assert-production-safety.sh');

    expect(manual).toContain('assert-production-safety.sh');
    expect(manual).toContain('strict production audit failed; rolling back');
    expect(audit).toContain('state SHA mismatch');
    expect(audit).toContain('assert_online "$ACTIVE_PROCESS"');
    expect(audit).toContain('assert_online "$PREVIOUS_PROCESS"');
  });

  it('fails production readiness when immutable release identity is missing', () => {
    for (const path of ['app/api/health/route.ts', 'lib/server/serviceReadiness.ts']) {
      const route = source(path);
      expect(route).toContain("error: 'RELEASE_GIT_SHA is missing'");
      expect(route).toContain('releaseIdentity.ok');
      expect(route).toContain('dependencies: { database, redis, paymentGateway, releaseIdentity }');
    }
  });

  it('keeps release identity and active port in a protected state file', () => {
    const deploy = source('ops/deploy/deploy-production-blue-green.sh');
    const workflow = source('.github/workflows/deploy-production.yml');

    expect(deploy).toContain('SOURCE_GIT_SHA must be the exact 40-character release SHA');
    expect(deploy).toContain('production-current.env');
    expect(deploy).toContain('ACTIVE_PORT=$NEW_PORT');
    expect(deploy).toContain('CURRENT_PROCESS_OVERRIDE');
    expect(deploy).toContain('bootstrap active-process override');
    expect(workflow).toContain('production-current.env');
    expect(workflow).toContain('ACTIVE_PORT');
    expect(workflow).toContain('steps.meta.outputs.release_sha');
  });

  it('creates and verifies a fresh database backup before production traffic mutation', () => {
    const workflow = source('.github/workflows/deploy-production.yml');
    const backup = source('scripts/deploy/create-production-backup.sh');
    const diskStep = workflow.indexOf('Check production release disk space');

    const backupStep = workflow.indexOf('Create fresh production database backup');
    const deployStep = workflow.indexOf('Atomic blue-green deploy on VPS');

    expect(backupStep).toBeGreaterThan(-1);
    expect(diskStep).toBeGreaterThan(-1);
    expect(workflow.slice(0, diskStep)).toContain(
      'bash -n scripts/deploy/check-production-disk-space.sh',
    );
    expect(workflow.slice(diskStep, backupStep)).toContain(
      '< scripts/deploy/check-production-disk-space.sh',
    );
    expect(backupStep).toBeGreaterThan(diskStep);
    expect(deployStep).toBeGreaterThan(backupStep);
    expect(workflow).toContain('scripts/deploy/create-production-backup.sh');
    expect(backup).toContain('pg_dump');
    expect(backup).toContain('.sql.gz');
    expect(backup).toContain('gzip -t');
    expect(backup).toContain('shared/env/production.env');
  });

  it('makes strict post-deploy success depend on database health and backup freshness', () => {
    const report = source('scripts/deploy/generate-post-deploy-report.mjs');

    expect(report).toContain('dbReadWriteCheck.ok');
    expect(report).toContain('backupCheck.ok');
    expect(report).toContain('const keepRollout =');
    expect(report).toContain('if (strict && !keepRollout)');
  });

  it('treats Redis as optional unless REDIS_REQUIRED is explicitly true', () => {
    const health = source('app/api/health/route.ts');
    const readiness = source('lib/server/serviceReadiness.ts');

    for (const route of [health, readiness]) {
      expect(route).toContain("process.env['REDIS_REQUIRED'] === 'true'");
      expect(route).toContain('ok: !required');
      expect(route).toContain('using no-cache fallback');
    }
  });
});
