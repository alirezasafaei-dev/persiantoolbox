import { lstatSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { runBoundedWorker } from './codex-worker-process.js';
import { summarizeWorkerProtocol, validateWorkerResult } from './codex-worker-evidence.js';

export const workerProfiles = {
  operator: {
    stage: 'ops-002-codex-canary-v1',
    scope: 'structured-public-qa-canary',
    pairs: [
      ['2026-10-23', '2026-11-01'],
      ['2026-10-23', '2026-10-23'],
      ['2024-02-28', '2024-03-01'],
    ],
  },
  schedulerLegacy: {
    stage: 'ops-002-scheduler-calendar-v1',
    scope: 'scheduler-calendar-contract',
    pairs: [
      ['2025-01-02', '2024-12-31'],
      ['2000-02-28', '2000-03-02'],
      ['2100-02-28', '2100-03-02'],
    ],
  },
  scheduler: {
    stage: 'ops-002-scheduler-calendar-v2',
    scope: 'scheduler-calendar-contract-v2',
    pairs: [
      ['1900-02-27', '1900-03-01'],
      ['2400-03-01', '2400-02-28'],
      ['2026-12-31', '2027-01-01'],
    ],
  },
} as const;
export type WorkerProfile = keyof typeof workerProfiles;

const schema = {
  type: 'object',
  properties: {
    cases: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          start: { type: 'string' },
          end: { type: 'string' },
          elapsedDays: { type: 'integer' },
          bothEndpoints: { type: 'integer' },
        },
        required: ['start', 'end', 'elapsedDays', 'bothEndpoints'],
        additionalProperties: false,
      },
    },
  },
  required: ['cases'],
  additionalProperties: false,
};

function verifyCases(value: unknown, pairs: (typeof workerProfiles)[WorkerProfile]['pairs']) {
  if (
    typeof value !== 'object' ||
    !value ||
    !('cases' in value) ||
    !Array.isArray(value.cases) ||
    value.cases.length !== pairs.length
  ) {
    throw new Error('Unexpected number of Codex canary cases');
  }
  const actual = value.cases as unknown[];
  for (const [index, [start, end]] of pairs.entries()) {
    const item = actual[index];
    if (
      typeof item !== 'object' ||
      !item ||
      Object.keys(item).length !== 4 ||
      !('start' in item) ||
      !('end' in item) ||
      !('elapsedDays' in item) ||
      !('bothEndpoints' in item)
    ) {
      throw new Error('Invalid Codex canary case');
    }
    const expected = Math.abs(Date.parse(end) - Date.parse(start)) / 86_400_000;
    if (
      item.start !== start ||
      item.end !== end ||
      item.elapsedDays !== expected ||
      item.bothEndpoints !== expected + 1
    ) {
      throw new Error('Codex canary acceptance check failed');
    }
  }
}

export async function runCodexWorkerCanary(
  binary: string,
  runtime: string,
  signal?: AbortSignal,
  profile: WorkerProfile = 'operator',
) {
  const { pairs, scope } = workerProfiles[profile];
  if (process.platform !== 'win32' || basename(binary).toLowerCase() !== 'codex.exe') {
    throw new Error('An explicit trusted Windows Codex executable is required');
  }
  mkdirSync(runtime, { recursive: true });
  if (!lstatSync(runtime).isDirectory()) throw new Error('Invalid worker runtime directory');
  const cwd = mkdtempSync(join(runtime, 'codex-canary-'));
  const schemaFile = join(cwd, 'schema.json');
  const artifact = join(cwd, 'result.json');
  writeFileSync(schemaFile, JSON.stringify(schema), { flag: 'wx' });
  const inherited = new Set([
    'SYSTEMROOT',
    'SYSTEMDRIVE',
    'WINDIR',
    'PATH',
    'COMSPEC',
    'PATHEXT',
    'TEMP',
    'TMP',
    'USERPROFILE',
    'APPDATA',
    'LOCALAPPDATA',
    'HOME',
    'CODEX_HOME',
    'HOMEDRIVE',
    'HOMEPATH',
  ]);
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => inherited.has(key.toUpperCase())),
  );
  const auth = await runBoundedWorker(
    binary,
    ['login', 'status'],
    cwd,
    env,
    10_000,
    signal,
    'stderr',
  );
  if (auth.code !== 0 || auth.stdout.trim() !== 'Logged in using ChatGPT') {
    throw new Error('Codex ChatGPT login preflight failed');
  }
  const prompt =
    'Return one JSON answer. For each Gregorian UTC pair in order, copy the two dates, calculate the absolute difference in whole days, and count days including both endpoints. No tools or commentary. ' +
    JSON.stringify(pairs);
  const args = [
    '-a',
    'never',
    '-c',
    'forced_login_method="chatgpt"',
    '-c',
    'web_search="disabled"',
    'exec',
    '--ignore-user-config',
    '--disable',
    'shell_tool',
    '--disable',
    'hooks',
    '--ephemeral',
    '--skip-git-repo-check',
    '--sandbox',
    'read-only',
    '--json',
    '--output-schema',
    schemaFile,
    '--output-last-message',
    artifact,
    '-C',
    cwd,
    prompt,
  ];
  const startedAt = new Date().toISOString();
  let phase = 'PROCESS_FAILED';
  let usage: ReturnType<typeof validateWorkerResult>;
  let exitCode: number;
  let protocol: ReturnType<typeof summarizeWorkerProtocol> | undefined;
  try {
    const run = await runBoundedWorker(binary, args, cwd, env, 65_000, signal);
    if (run.code !== 0) throw new Error('Codex canary exited unsuccessfully');
    exitCode = run.code;
    phase = 'ARTIFACT_REJECTED';
    const stat = lstatSync(artifact);
    if (!stat.isFile() || stat.size > 32_000) throw new Error('Invalid Codex artifact');
    const result = readFileSync(artifact, 'utf8');
    phase = 'WORKER_EVIDENCE_REJECTED';
    try {
      usage = validateWorkerResult(run.code, run.stdout, result, (value) =>
        verifyCases(value, pairs),
      );
    } catch (error) {
      protocol = summarizeWorkerProtocol(run.stdout, result);
      throw error;
    }
  } catch (error) {
    writeFileSync(
      join(cwd, 'failure.json'),
      JSON.stringify({ status: signal?.aborted ? 'CANCELLED' : phase, protocol }) + '\n',
      { flag: 'wx', flush: true },
    );
    throw error;
  }
  if (signal?.aborted) throw new Error('Worker cancelled');
  const receipt = {
    status: 'COMPLETED',
    taskId: 'OPS-002',
    provider: 'codex-chatgpt',
    scope,
    cases: pairs.length,
    usage,
    startedAt,
    completedAt: new Date().toISOString(),
    exitCode,
  };
  writeFileSync(join(cwd, 'receipt.json'), JSON.stringify(receipt) + '\n', {
    flag: 'wx',
    flush: true,
  });
  return receipt;
}
