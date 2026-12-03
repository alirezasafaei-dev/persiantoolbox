import { createHash, randomUUID } from 'node:crypto';
import {
  linkSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, join } from 'node:path';
import { workerProfiles } from './codex-worker-canary.js';
import type { runCodexWorkerCanary, WorkerProfile } from './codex-worker-canary.js';

export interface PortfolioPaths {
  backlog: string;
  state: string;
  runtime: string;
}

interface Task {
  task_id: string;
  project: string;
  status: string;
  priority: string;
  dependencies: string[];
  duplicate_fingerprint: string;
  approval_required: boolean;
  deployment_required: boolean;
}

type Mode = 'RUNNING' | 'PAUSED' | 'STOPPED' | 'EMERGENCY_STOP';
type Control = 'pause' | 'resume' | 'stop' | 'emergency-stop' | 'clear-emergency';

const pilotTask = 'OPS-002';
const idPattern = /^[A-Z0-9]+(?:-[A-Z0-9]+)+$/;

function missing(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

function readJson(path: string): unknown {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > 2_000_000) throw new Error('Invalid portfolio file');
  return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) as unknown;
}

function object(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid portfolio object');
  return value as Record<string, unknown>;
}

function strings(value: unknown): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string'))
    throw new Error('Invalid portfolio list');
  return value as string[];
}

function taskFrom(value: unknown): Task {
  const raw = object(value);
  const {
    task_id,
    project,
    status,
    priority,
    duplicate_fingerprint,
    approval_required,
    deployment_required,
  } = raw;
  if (
    typeof task_id !== 'string' ||
    !idPattern.test(task_id) ||
    task_id.length > 80 ||
    typeof project !== 'string' ||
    !/^[a-z0-9-]{1,80}$/.test(project) ||
    typeof status !== 'string' ||
    !/^[A-Z_]{1,32}$/.test(status) ||
    typeof priority !== 'string' ||
    !/^(P[0-3]|HOLD)$/.test(priority) ||
    typeof duplicate_fingerprint !== 'string' ||
    duplicate_fingerprint.length === 0 ||
    duplicate_fingerprint.length > 200 ||
    typeof approval_required !== 'boolean' ||
    typeof deployment_required !== 'boolean'
  ) {
    throw new Error('Invalid task fields');
  }
  return {
    task_id,
    project,
    status,
    priority,
    duplicate_fingerprint,
    approval_required,
    deployment_required,
    dependencies: strings(raw['dependencies']),
  };
}

function readInputs(paths: PortfolioPaths) {
  const source = object(readJson(paths.backlog));
  const state = object(readJson(paths.state));
  if (!Array.isArray(source['tasks']) || source['tasks'].length > 500)
    throw new Error('Invalid portfolio task list');
  const tasks = source['tasks'].map(taskFrom);
  const byId = new Map(tasks.map((task) => [task.task_id, task]));
  if (
    byId.size !== tasks.length ||
    new Set(tasks.map((task) => task.duplicate_fingerprint)).size !== tasks.length
  ) {
    throw new Error('Duplicate portfolio task');
  }
  const done = new Set<string>();
  const visiting = new Set<string>();
  function visit(id: string) {
    if (done.has(id)) return;
    const task = byId.get(id);
    if (!task || visiting.has(id)) throw new Error('Invalid portfolio dependency graph');
    visiting.add(id);
    task.dependencies.forEach(visit);
    visiting.delete(id);
    done.add(id);
  }
  tasks.forEach((task) => visit(task.task_id));
  const order = strings(state['preferred_order']);
  if (new Set(order).size !== order.length || order.some((id) => !byId.has(id)))
    throw new Error('Invalid portfolio ordering');
  const paused = new Set(strings(state['paused_projects'] ?? []));
  if (!Array.isArray(state['claims'] ?? [])) throw new Error('Invalid portfolio claims');
  const claims = new Set(
    ((state['claims'] ?? []) as unknown[]).map((claim) => {
      const id = object(claim)['task_id'];
      if (typeof id !== 'string' || !byId.has(id)) throw new Error('Invalid portfolio claim');
      return id;
    }),
  );
  return { tasks, byId, paused, order, claims };
}

function controlFile(paths: PortfolioPaths) {
  return join(paths.runtime, 'control.json');
}

function mode(paths: PortfolioPaths): Mode {
  try {
    const raw = object(readJson(controlFile(paths)))['mode'];
    if (raw === 'RUNNING' || raw === 'PAUSED' || raw === 'STOPPED' || raw === 'EMERGENCY_STOP')
      return raw;
    throw new Error('Invalid portfolio control state');
  } catch (error) {
    if (missing(error, 'ENOENT')) return 'RUNNING';
    throw error;
  }
}

function ensureRuntime(paths: PortfolioPaths) {
  mkdirSync(paths.runtime, { recursive: true });
  if (!lstatSync(paths.runtime).isDirectory())
    throw new Error('Invalid portfolio runtime directory');
}

function publish(path: string, value: unknown, replace: boolean): boolean {
  const temporary = `${path}.${randomUUID()}.tmp`;
  writeFileSync(temporary, JSON.stringify(value) + '\n', { flag: 'wx', flush: true, mode: 0o600 });
  try {
    if (replace) renameSync(temporary, path);
    else linkSync(temporary, path);
    return true;
  } catch (error) {
    if (!replace && missing(error, 'EEXIST')) return false;
    throw error;
  } finally {
    try {
      unlinkSync(temporary);
    } catch (error) {
      if (!missing(error, 'ENOENT')) throw error;
    }
  }
}

export function controlPortfolio(paths: PortfolioPaths, action: Control): Mode {
  const current = mode(paths);
  if (current === 'EMERGENCY_STOP' && action !== 'clear-emergency' && action !== 'emergency-stop') {
    throw new Error('Emergency stop must be explicitly cleared first');
  }
  const next = {
    pause: 'PAUSED',
    stop: 'STOPPED',
    resume: 'RUNNING',
    'emergency-stop': 'EMERGENCY_STOP',
    'clear-emergency': 'STOPPED',
  } as const;
  ensureRuntime(paths);
  publish(controlFile(paths), { mode: next[action] }, true);
  return next[action];
}

function receiptPath(paths: PortfolioPaths, task: Task): string {
  const key = createHash('sha256')
    .update('portfolio-contract/v1\0')
    .update(JSON.stringify([task.task_id, task.project, task.duplicate_fingerprint]))
    .digest('hex');
  return join(paths.runtime, `receipt-${key}.json`);
}

function hasReceipt(paths: PortfolioPaths, task: Task): boolean {
  try {
    const receipt = object(readJson(receiptPath(paths, task)));
    if (
      receipt['taskId'] !== task.task_id ||
      receipt['status'] !== 'COMPLETED' ||
      receipt['provider'] !== 'local' ||
      receipt['costUsd'] !== 0 ||
      typeof receipt['completedAt'] !== 'string' ||
      !Number.isFinite(Date.parse(receipt['completedAt']))
    ) {
      throw new Error('Invalid portfolio receipt');
    }
    return true;
  } catch (error) {
    if (missing(error, 'ENOENT')) return false;
    throw error;
  }
}

function gate(input: ReturnType<typeof readInputs>, task: Task) {
  if (
    task.priority === 'HOLD' ||
    input.paused.has(task.project) ||
    !input.order.includes(task.task_id)
  )
    return 'SKIPPED';
  if (task.status === 'WAITING_FOR_OWNER') return 'WAITING_FOR_OWNER';
  if (task.status !== 'READY_FOR_REVIEW') return 'SKIPPED';
  if (task.approval_required || task.deployment_required) return 'WAITING_FOR_OWNER';
  if (input.claims.has(task.task_id)) return 'CLAIMED';
  if (task.dependencies.some((id) => input.byId.get(id)?.status !== 'DONE_VERIFIED'))
    return 'BLOCKED';
  return 'READY';
}

function route(paths: PortfolioPaths, input: ReturnType<typeof readInputs>, task: Task) {
  const status = gate(input, task);
  if (status !== 'READY') return status;
  if (task.task_id !== pilotTask || task.project !== 'persiantoolbox') return 'BLOCKED';
  return hasReceipt(paths, task) ? 'RECORDED' : 'READY';
}

export function inspectPortfolio(paths: PortfolioPaths, now = new Date()) {
  const input = readInputs(paths);
  return {
    mode: mode(paths),
    tasks: input.tasks.map((task) => ({ id: task.task_id, status: route(paths, input, task) })),
    worker: workerStatus(paths, 'operator'),
    schedulerWorker: workerStatus(paths, 'scheduler'),
    previousSchedulerWorker: workerStatus(paths, 'schedulerLegacy'),
    adapters: {
      local: 'READY',
      codex: 'BOUNDED_OPT_IN',
      gemini: 'BILLING_UNVERIFIED',
      opencode: 'ISOLATION_REQUIRED',
    },
    costLimitUsd: 0,
    codexBudget: inspectCodexBudget(paths, now.toISOString().slice(0, 10)),
  };
}

function workerFile(
  paths: PortfolioPaths,
  profile: WorkerProfile,
  suffix: 'claim' | 'checkpoint' | 'receipt',
) {
  return join(paths.runtime, `${workerProfiles[profile].stage}-${suffix}.json`);
}

function readWorkerFile(
  paths: PortfolioPaths,
  profile: WorkerProfile,
  suffix: Parameters<typeof workerFile>[2],
) {
  try {
    const record = object(readJson(workerFile(paths, profile, suffix)));
    if (record['stage'] !== workerProfiles[profile].stage)
      throw new Error('Invalid worker stage record');
    return record;
  } catch (error) {
    if (missing(error, 'ENOENT')) return undefined;
    throw error;
  }
}

function codexBudgetFile(paths: PortfolioPaths, utcDate: string) {
  return join(paths.runtime, `codex-budget-${utcDate}.json`);
}

function inspectCodexBudget(paths: PortfolioPaths, utcDate: string) {
  let used = false;
  try {
    const record = object(readJson(codexBudgetFile(paths, utcDate)));
    if (record['utcDate'] !== utcDate || record['provider'] !== 'codex-chatgpt')
      throw new Error('Invalid Codex attempt reservation');
    used = true;
  } catch (error) {
    if (!missing(error, 'ENOENT')) throw error;
  }
  // Claims made before the reservation format existed already count for their day.
  for (const profile of Object.keys(workerProfiles) as WorkerProfile[]) {
    const claim = readWorkerFile(paths, profile, 'claim');
    if (!claim) continue;
    const at = claim['claimedAt'];
    if (typeof at !== 'string' || !Number.isFinite(Date.parse(at)))
      throw new Error('Invalid Codex worker claim timestamp');
    used ||= new Date(at).toISOString().slice(0, 10) >= utcDate;
  }
  return { utcDate, attemptLimit: 1, remainingAttempts: used ? 0 : 1 };
}

function verifyWorkerRecord(record: Record<string, unknown>, profile: WorkerProfile) {
  const usage = object(record['usage']);
  const started = record['startedAt'];
  const completed = record['completedAt'];
  const [input, cached, output] = [
    usage['inputTokens'],
    usage['cachedInputTokens'],
    usage['outputTokens'],
  ];
  if (
    record['status'] !== 'COMPLETED' ||
    record['taskId'] !== pilotTask ||
    record['provider'] !== 'codex-chatgpt' ||
    record['scope'] !== workerProfiles[profile].scope ||
    record['cases'] !== workerProfiles[profile].pairs.length ||
    record['exitCode'] !== 0 ||
    typeof started !== 'string' ||
    typeof completed !== 'string' ||
    !(Date.parse(started) <= Date.parse(completed)) ||
    typeof input !== 'number' ||
    typeof cached !== 'number' ||
    typeof output !== 'number' ||
    [input, cached, output].some((count) => !Number.isSafeInteger(count) || count < 0) ||
    cached > input
  )
    throw new Error('Invalid worker evidence record');
  return {
    taskId: pilotTask,
    profile,
    completedAt: new Date(completed).toISOString(),
    usage: { inputTokens: input, cachedInputTokens: cached, outputTokens: output },
  };
}

function verifiedWorkerReceipt(paths: PortfolioPaths, profile: WorkerProfile) {
  const receipt = readWorkerFile(paths, profile, 'receipt');
  if (!receipt) return undefined;
  const evidence = verifyWorkerRecord(receipt, profile);
  const claim = readWorkerFile(paths, profile, 'claim');
  if (!claim || receipt['taskReceipt'] !== claim['taskReceipt'])
    throw new Error('Worker receipt does not match its claim');
  return evidence;
}

function workerStatus(paths: PortfolioPaths, profile: WorkerProfile) {
  if (verifiedWorkerReceipt(paths, profile)) return 'WORKER_VERIFIED';
  return readWorkerFile(paths, profile, 'claim') ? 'NEEDS_RECONCILIATION' : 'UNSTARTED';
}

export function summarizePortfolioReport(
  paths: PortfolioPaths,
  period: 'daily' | 'weekly',
  now = new Date(),
) {
  const state = inspectPortfolio(paths, now);
  const start = new Date(now);
  start.setUTCHours(0, 0, 0, 0);
  if (period === 'weekly') start.setUTCDate(start.getUTCDate() - 6);
  const workerRuns = (Object.keys(workerProfiles) as WorkerProfile[])
    .map((profile) => verifiedWorkerReceipt(paths, profile))
    .filter((run) => run !== undefined)
    .filter(
      (run) =>
        Date.parse(run.completedAt) >= start.getTime() &&
        Date.parse(run.completedAt) <= now.getTime(),
    )
    .sort((a, b) => a.completedAt.localeCompare(b.completedAt));
  const task = readInputs(paths).byId.get('PT-PRODUCT-001');
  const pdfRuns =
    task?.project === 'persiantoolbox'
      ? verifiedPdfReceipts(paths, task).filter(
          (run) =>
            Date.parse(run.completedAt) >= start.getTime() &&
            Date.parse(run.completedAt) <= now.getTime(),
        )
      : [];
  const usage = { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 };
  for (const run of workerRuns) {
    usage.inputTokens += run.usage.inputTokens;
    usage.cachedInputTokens += run.usage.cachedInputTokens;
    usage.outputTokens += run.usage.outputTokens;
  }
  return {
    ...state,
    fromUtc: start.toISOString().slice(0, 10),
    throughUtc: now.toISOString().slice(0, 10),
    workerRuns,
    pdfRuns,
    usage,
    waitingForOwner: state.tasks
      .filter((task) => task.status === 'WAITING_FOR_OWNER')
      .map((task) => task.id),
  };
}

export async function runPortfolioWorkerCycle(
  paths: PortfolioPaths,
  runWorker: () => ReturnType<typeof runCodexWorkerCanary>,
  signal?: AbortSignal,
  profile: WorkerProfile = 'operator',
) {
  const current = mode(paths);
  if (current !== 'RUNNING') return { status: current };
  const initial = workerStatus(paths, profile);
  const stage = workerProfiles[profile].stage;
  if (initial === 'WORKER_VERIFIED') return { status: initial };
  const input = readInputs(paths);
  const task = input.byId.get(pilotTask);
  if (!task || route(paths, input, task) !== 'RECORDED' || signal?.aborted)
    return { status: initial === 'UNSTARTED' ? 'IDLE' : initial };

  const taskReceipt = basename(receiptPath(paths, task));
  const eligible = () => {
    if (signal?.aborted || mode(paths) !== 'RUNNING') return false;
    const latest = readInputs(paths);
    const entry = latest.byId.get(pilotTask);
    return (
      entry?.duplicate_fingerprint === task.duplicate_fingerprint &&
      route(paths, latest, entry) === 'RECORDED'
    );
  };
  const promote = () => {
    const claim = readWorkerFile(paths, profile, 'claim');
    const checkpoint = readWorkerFile(paths, profile, 'checkpoint');
    if (
      checkpoint &&
      claim?.['taskReceipt'] === taskReceipt &&
      checkpoint['taskReceipt'] === taskReceipt &&
      eligible()
    ) {
      verifyWorkerRecord(checkpoint, profile);
      publish(workerFile(paths, profile, 'receipt'), checkpoint, false);
    }
    return { status: workerStatus(paths, profile) };
  };
  if (initial === 'NEEDS_RECONCILIATION') return promote();

  ensureRuntime(paths);
  if (!eligible()) return { status: 'IDLE' };
  const claimedAt = new Date().toISOString();
  const utcDate = claimedAt.slice(0, 10);
  if (
    inspectCodexBudget(paths, utcDate).remainingAttempts === 0 ||
    !publish(codexBudgetFile(paths, utcDate), { utcDate, provider: 'codex-chatgpt', stage }, false)
  )
    return { status: 'QUOTA_WAIT' };

  // An interrupted call may already have consumed quota. Keep its claim, even
  // if the task fingerprint changes. Only accept a checkpoint from this task.
  if (!publish(workerFile(paths, profile, 'claim'), { stage, taskReceipt, claimedAt }, false))
    return promote();

  try {
    if (eligible()) {
      const evidence = await runWorker();
      const checkpoint = { stage, taskReceipt, ...evidence };
      verifyWorkerRecord(checkpoint, profile);
      publish(workerFile(paths, profile, 'checkpoint'), checkpoint, false);
      return promote();
    }
  } catch {
    // The durable claim is the evidence when the attempt has no accepted result.
    // Provider output and error strings do not belong in the portfolio projection.
  }
  return { status: 'NEEDS_RECONCILIATION' as const };
}

export function runPortfolioCycle(paths: PortfolioPaths) {
  const current = mode(paths);
  if (current !== 'RUNNING') return { status: current };
  const input = readInputs(paths);
  // Validation itself is deterministic and has no side effect. The receipt is
  // published exclusively, so interrupted or concurrent probes cannot publish twice.
  const task = input.order
    .map((id) => input.byId.get(id))
    .find((candidate) => candidate && route(paths, input, candidate) === 'READY');
  if (!task) return { status: 'IDLE' };
  ensureRuntime(paths);
  const updatedMode = mode(paths);
  if (updatedMode !== 'RUNNING') return { status: updatedMode };
  const receipt = {
    status: 'COMPLETED',
    taskId: task.task_id,
    provider: 'local',
    costUsd: 0,
    completedAt: new Date().toISOString(),
  } as const;
  if (!publish(receiptPath(paths, task), receipt, false)) return { status: 'IDLE' };
  return receipt;
}

export interface PdfCandidate {
  base: string;
  head: string;
}

function pdfReceiptName(paths: PortfolioPaths, task: Task, candidate: PdfCandidate) {
  const digest = createHash('sha256')
    .update(JSON.stringify([basename(receiptPath(paths, task)), candidate.base, candidate.head]))
    .digest('hex');
  return `pdf-diff-${digest}.json`;
}

function readPdfReceipt(paths: PortfolioPaths, task: Task, file: string) {
  const receipt = object(readJson(join(paths.runtime, file)));
  const { base, head, completedAt } = receipt;
  const sha = /^[a-f0-9]{40}$/;
  if (
    receipt['taskId'] !== task.task_id ||
    receipt['check'] !== 'git-diff-check' ||
    receipt['costUsd'] !== 0 ||
    typeof base !== 'string' ||
    !sha.test(base) ||
    typeof head !== 'string' ||
    !sha.test(head) ||
    head === base ||
    typeof completedAt !== 'string' ||
    !Number.isFinite(Date.parse(completedAt))
  )
    throw new Error('Invalid PDF verification receipt');
  if (file !== pdfReceiptName(paths, task, { base, head })) return undefined;
  return { taskId: task.task_id, base, head, completedAt: new Date(completedAt).toISOString() };
}

function verifiedPdfReceipts(paths: PortfolioPaths, task: Task) {
  try {
    const files = readdirSync(paths.runtime).filter((name) =>
      /^pdf-diff-[a-f0-9]{64}\.json$/.test(name),
    );
    if (files.length > 200) throw new Error('Too many PDF verification receipts');
    return files
      .map((name) => readPdfReceipt(paths, task, name))
      .filter((receipt) => receipt !== undefined);
  } catch (error) {
    if (missing(error, 'ENOENT')) return [];
    throw error;
  }
}

export async function runPortfolioBatch(
  paths: PortfolioPaths,
  runWorker: Parameters<typeof runPortfolioWorkerCycle>[1],
  candidate: PdfCandidate,
  verifyPdf: (candidate: PdfCandidate) => PdfCandidate,
  signal?: AbortSignal,
  profile: WorkerProfile = 'operator',
) {
  const sha = /^[a-f0-9]{40}$/;
  if (!sha.test(candidate.base) || !sha.test(candidate.head) || candidate.base === candidate.head)
    throw new Error('PDF candidate requires two distinct, immutable commit IDs');
  const result = {
    intake: 'IDLE',
    worker: 'IDLE',
    workerProfile: profile,
    pdf: 'IDLE',
    stages: [] as { taskId: string; status: string }[],
  };
  const initial = mode(paths);
  if (initial !== 'RUNNING' || signal?.aborted) {
    const status = signal?.aborted && initial === 'RUNNING' ? 'CANCELLED' : initial;
    return { ...result, intake: status, worker: status, pdf: status };
  }
  for (const taskId of readInputs(paths).order) {
    // The order is scoped to this cycle; permissions and claims are read just
    // before work so a worker cannot reuse stale eligibility for the next stage.
    const input = readInputs(paths);
    const task = input.byId.get(taskId);
    if (!task) continue;
    const current = mode(paths);
    let status: string =
      current === 'RUNNING' && !signal?.aborted
        ? gate(input, task)
        : current === 'RUNNING'
          ? 'CANCELLED'
          : current;
    if (taskId === pilotTask && task.project === 'persiantoolbox') {
      if (status === 'READY') {
        result.intake = runPortfolioCycle(paths).status;
        status = (await runPortfolioWorkerCycle(paths, runWorker, signal, profile)).status;
      }
      result.worker = status;
    } else if (taskId === 'PT-PRODUCT-001' && task.project === 'persiantoolbox') {
      if (status === 'READY') status = runPdfCandidate(paths, task, candidate, verifyPdf, signal);
      result.pdf = status;
    } else if (status === 'READY') {
      status = 'BLOCKED';
    }
    result.stages.push({ taskId, status });
  }
  return result;
}

function runPdfCandidate(
  paths: PortfolioPaths,
  task: Task,
  candidate: PdfCandidate,
  verifyPdf: (candidate: PdfCandidate) => PdfCandidate,
  signal?: AbortSignal,
) {
  const file = pdfReceiptName(paths, task, candidate);
  try {
    if (!readPdfReceipt(paths, task, file)) throw new Error('Invalid PDF verification receipt');
    return 'PDF_DIFF_VERIFIED';
  } catch (error) {
    if (!missing(error, 'ENOENT')) throw error;
  }
  try {
    const verified = verifyPdf(candidate);
    if (verified.base !== candidate.base || verified.head !== candidate.head)
      throw new Error('Unexpected PDF verification result');
  } catch {
    return 'DIFF_CHECK_FAILED';
  }
  const latest = readInputs(paths);
  const entry = latest.byId.get(task.task_id);
  if (
    mode(paths) !== 'RUNNING' ||
    signal?.aborted ||
    entry?.project !== task.project ||
    entry.duplicate_fingerprint !== task.duplicate_fingerprint ||
    gate(latest, entry) !== 'READY'
  )
    return 'RECHECK_REQUIRED';
  ensureRuntime(paths);
  publish(
    join(paths.runtime, file),
    {
      taskId: task.task_id,
      check: 'git-diff-check',
      ...candidate,
      costUsd: 0,
      completedAt: new Date().toISOString(),
    },
    false,
  );
  return 'PDF_DIFF_VERIFIED';
}
