import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  controlPortfolio,
  runPortfolioCycle,
  runPortfolioWorkerCycle,
  runPortfolioBatch,
  inspectPortfolio,
  summarizePortfolioReport,
} from '../../scripts/growth/agent-loop/portfolio.js';

const roots: string[] = [];
const workerEvidence = {
  status: 'COMPLETED' as const,
  taskId: 'OPS-002' as const,
  provider: 'codex-chatgpt' as const,
  scope: 'structured-public-qa-canary' as const,
  cases: 3 as const,
  usage: { inputTokens: 10, cachedInputTokens: 0, outputTokens: 2 },
  startedAt: '2026-11-29T00:00:00.000Z',
  completedAt: '2026-11-29T00:00:01.000Z',
  exitCode: 0,
};
const task = (task_id: string, extra = {}) => ({
  task_id,
  status: 'READY_FOR_REVIEW',
  priority: 'P1',
  project: 'persiantoolbox',
  duplicate_fingerprint: task_id,
  dependencies: [],
  approval_required: false,
  deployment_required: false,
  ...extra,
});
function fixture(tasks = [task('OPS-002')], paused_projects: string[] = []) {
  const root = mkdtempSync(join(tmpdir(), 'asdev-portfolio-'));
  roots.push(root);
  const backlog = join(root, 'MASTER_BACKLOG.json');
  const state = join(root, 'ACTIVE_STATE.json');
  const runtime = join(root, 'runtime');
  writeFileSync(backlog, JSON.stringify({ tasks }));
  writeFileSync(
    state,
    JSON.stringify({ preferred_order: tasks.map((x) => x.task_id), paused_projects }),
  );
  return { backlog, state, runtime };
}
afterEach(() => {
  vi.useRealTimers();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('zero-spend portfolio intake', () => {
  it('summarizes only validated receipts within the report window and lists owner decisions', async () => {
    const f = fixture([
      task('OPS-002'),
      task('APPROVAL-001', { status: 'WAITING_FOR_OWNER', note: 'private-marker' }),
      task('PT-PRODUCT-001'),
    ]);
    vi.setSystemTime(new Date('2026-11-29T02:00:00Z'));
    const candidate = { base: 'a'.repeat(40), head: 'b'.repeat(40) };
    await runPortfolioBatch(
      f,
      async () => workerEvidence,
      candidate,
      () => candidate,
    );
    const now = new Date('2026-12-03T11:00:00Z');
    expect(summarizePortfolioReport(f, 'daily', now)).toMatchObject({
      fromUtc: '2026-12-03',
      workerRuns: [],
      pdfRuns: [],
      waitingForOwner: ['APPROVAL-001'],
      usage: { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 },
    });
    const report = summarizePortfolioReport(f, 'weekly', now);
    expect(report).toMatchObject({
      fromUtc: '2026-11-27',
      throughUtc: '2026-12-03',
      workerRuns: [
        { taskId: 'OPS-002', profile: 'operator', completedAt: workerEvidence.completedAt },
      ],
      usage: workerEvidence.usage,
      pdfRuns: [{ taskId: 'PT-PRODUCT-001', ...candidate }],
      waitingForOwner: ['APPROVAL-001'],
    });
    expect(JSON.stringify(report)).not.toContain('private-marker');
    expect(JSON.stringify(report)).not.toContain(f.runtime);
  });
  it('tracks scheduled contract evidence without reopening an uncertain operator claim', async () => {
    vi.setSystemTime(new Date('2026-11-29T23:59:00Z'));
    const f = fixture();
    runPortfolioCycle(f);
    const operatorWorker = vi.fn(async () => {
      throw new Error('uncertain');
    });
    expect(await runPortfolioWorkerCycle(f, operatorWorker)).toEqual({
      status: 'NEEDS_RECONCILIATION',
    });
    const schedulerWorker = vi.fn(async () => ({
      ...workerEvidence,
      scope: 'scheduler-calendar-contract-v2' as const,
    }));
    expect(await runPortfolioWorkerCycle(f, schedulerWorker, undefined, 'scheduler')).toEqual({
      status: 'QUOTA_WAIT',
    });
    expect(schedulerWorker).not.toHaveBeenCalled();
    expect(inspectPortfolio(f).codexBudget).toMatchObject({ remainingAttempts: 0 });
    vi.setSystemTime(new Date('2026-11-30T00:01:00Z'));
    expect(await runPortfolioWorkerCycle(f, schedulerWorker, undefined, 'scheduler')).toEqual({
      status: 'WORKER_VERIFIED',
    });
    expect(await runPortfolioWorkerCycle(f, schedulerWorker, undefined, 'scheduler')).toEqual({
      status: 'WORKER_VERIFIED',
    });
    expect(inspectPortfolio(f)).toMatchObject({
      worker: 'NEEDS_RECONCILIATION',
      schedulerWorker: 'WORKER_VERIFIED',
    });
    expect(operatorWorker).toHaveBeenCalledTimes(1);
    expect(schedulerWorker).toHaveBeenCalledTimes(1);
  });

  it('reserves one attempt across competing profiles and leaves independent work eligible', async () => {
    const f = fixture([task('OPS-002'), task('PT-PRODUCT-001')]);
    runPortfolioCycle(f);
    const worker = vi.fn(async () => workerEvidence);
    const scheduler = vi.fn(async () => ({
      ...workerEvidence,
      scope: 'scheduler-calendar-contract-v2' as const,
    }));
    const [first, second] = await Promise.all([
      runPortfolioWorkerCycle(f, worker),
      runPortfolioWorkerCycle(f, scheduler, undefined, 'scheduler'),
    ]);
    expect(first.status).toBe('WORKER_VERIFIED');
    expect(second.status).toBe('QUOTA_WAIT');
    const candidate = { base: 'a'.repeat(40), head: 'b'.repeat(40) };
    const batch = await runPortfolioBatch(
      f,
      scheduler,
      candidate,
      () => candidate,
      undefined,
      'scheduler',
    );
    expect(batch).toMatchObject({ worker: 'QUOTA_WAIT', pdf: 'PDF_DIFF_VERIFIED' });
    expect(worker).toHaveBeenCalledTimes(1);
    expect(scheduler).not.toHaveBeenCalled();
  });
  it('continues to the PDF candidate after an unresolved worker and an owner gate', async () => {
    const f = fixture([
      task('OPS-002'),
      task('APPROVAL-001', { approval_required: true }),
      task('PT-PRODUCT-001'),
    ]);
    const worker = vi.fn(async () => {
      throw new Error('uncertain model outcome');
    });
    const verify = vi.fn(() => ({ base: 'a'.repeat(40), head: 'b'.repeat(40) }));
    const candidate = { base: 'a'.repeat(40), head: 'b'.repeat(40) };
    expect(await runPortfolioBatch(f, worker, candidate, verify)).toMatchObject({
      worker: 'NEEDS_RECONCILIATION',
      pdf: 'PDF_DIFF_VERIFIED',
    });
    expect(inspectPortfolio(f).tasks[1]?.status).toBe('WAITING_FOR_OWNER');
    expect(await runPortfolioBatch(f, worker, candidate, verify)).toMatchObject({
      worker: 'NEEDS_RECONCILIATION',
      pdf: 'PDF_DIFF_VERIFIED',
    });
    expect(worker).toHaveBeenCalledTimes(1);
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it('blocks a PDF candidate behind the owner gate', async () => {
    const f = fixture([task('PT-PRODUCT-001', { approval_required: true })]);
    const worker = vi.fn(async () => workerEvidence);
    const candidate = { base: 'a'.repeat(40), head: 'b'.repeat(40) };
    const verify = vi.fn(() => candidate);
    expect(await runPortfolioBatch(f, worker, candidate, verify)).toMatchObject({
      worker: 'IDLE',
      pdf: 'WAITING_FOR_OWNER',
    });
    expect(worker).not.toHaveBeenCalled();
    expect(verify).not.toHaveBeenCalled();
  });

  it('runs fresh stages in canonical order and includes owner waits in the execution trace', async () => {
    const f = fixture([
      task('PT-PRODUCT-001'),
      task('APPROVAL-001', { status: 'WAITING_FOR_OWNER' }),
      task('OPS-002'),
    ]);
    const execution: string[] = [];
    const candidate = { base: 'a'.repeat(40), head: 'b'.repeat(40) };
    const verify = vi.fn(() => {
      execution.push('pdf');
      return candidate;
    });
    const worker = vi.fn(async () => {
      execution.push('codex');
      return workerEvidence;
    });

    const run = await runPortfolioBatch(f, worker, candidate, verify);
    expect(execution).toEqual(['pdf', 'codex']);
    expect(run.stages).toEqual([
      { taskId: 'PT-PRODUCT-001', status: 'PDF_DIFF_VERIFIED' },
      { taskId: 'APPROVAL-001', status: 'WAITING_FOR_OWNER' },
      { taskId: 'OPS-002', status: 'WORKER_VERIFIED' },
    ]);
    expect(inspectPortfolio(f).tasks[1]?.status).toBe('WAITING_FOR_OWNER');
    await runPortfolioBatch(f, worker, candidate, verify);
    expect(execution).toEqual(['pdf', 'codex']);
  });

  it('rechecks emergency stop before starting a second independent stage', async () => {
    const f = fixture([task('PT-PRODUCT-001'), task('OPS-002')]);
    const candidate = { base: 'a'.repeat(40), head: 'b'.repeat(40) };
    const worker = vi.fn(async () => workerEvidence);
    const run = await runPortfolioBatch(f, worker, candidate, () => {
      controlPortfolio(f, 'emergency-stop');
      return candidate;
    });
    expect(run.pdf).toBe('RECHECK_REQUIRED');
    expect(run.worker).toBe('EMERGENCY_STOP');
    expect(worker).not.toHaveBeenCalled();
  });
  it('claims the approved worker stage once across competing cycles and restarts', async () => {
    const f = fixture([task('EXTERNAL-001', { approval_required: true }), task('OPS-002')]);
    const worker = vi.fn(async () => workerEvidence);
    expect(await runPortfolioWorkerCycle(f, worker)).toEqual({ status: 'IDLE' });
    expect(runPortfolioCycle(f).status).toBe('COMPLETED');
    const results = await Promise.all([
      runPortfolioWorkerCycle(f, worker),
      runPortfolioWorkerCycle(f, worker),
    ]);
    expect(results.map((result) => result.status)).toEqual([
      'WORKER_VERIFIED',
      'NEEDS_RECONCILIATION',
    ]);
    expect(await runPortfolioWorkerCycle(f, worker)).toEqual({ status: 'WORKER_VERIFIED' });
    expect(worker).toHaveBeenCalledTimes(1);
    expect(inspectPortfolio(f).tasks[0]?.status).toBe('WAITING_FOR_OWNER');
  });

  it('blocks repeat dispatch after an uncertain result, even after a fingerprint change', async () => {
    const f = fixture();
    runPortfolioCycle(f);
    const broken = vi.fn(async () => {
      throw new Error('private details');
    });
    expect(await runPortfolioWorkerCycle(f, broken)).toEqual({
      status: 'NEEDS_RECONCILIATION',
    });
    writeFileSync(
      f.backlog,
      JSON.stringify({ tasks: [task('OPS-002', { duplicate_fingerprint: 'changed' })] }),
    );
    const worker = vi.fn(async () => workerEvidence);
    expect(await runPortfolioWorkerCycle(f, worker)).toEqual({ status: 'NEEDS_RECONCILIATION' });
    expect(worker).not.toHaveBeenCalled();
  });

  it('withholds verification if execution mode changes before publication', async () => {
    const f = fixture();
    runPortfolioCycle(f);
    const worker = vi.fn(async () => {
      controlPortfolio(f, 'emergency-stop');
      return workerEvidence;
    });
    expect(await runPortfolioWorkerCycle(f, worker)).toEqual({ status: 'NEEDS_RECONCILIATION' });
    expect(await runPortfolioWorkerCycle(f, worker)).toEqual({ status: 'EMERGENCY_STOP' });
    expect(worker).toHaveBeenCalledTimes(1);
    controlPortfolio(f, 'clear-emergency');
    controlPortfolio(f, 'resume');
    expect(await runPortfolioWorkerCycle(f, worker)).toEqual({ status: 'WORKER_VERIFIED' });
    expect(worker).toHaveBeenCalledTimes(1);
  });

  it('does not publish a checkpoint when the canonical task no longer matches its claim', async () => {
    const f = fixture();
    runPortfolioCycle(f);
    const worker = vi.fn(async () => {
      controlPortfolio(f, 'pause');
      return workerEvidence;
    });
    expect(await runPortfolioWorkerCycle(f, worker)).toEqual({ status: 'NEEDS_RECONCILIATION' });
    controlPortfolio(f, 'resume');
    writeFileSync(
      f.backlog,
      JSON.stringify({ tasks: [task('OPS-002', { duplicate_fingerprint: 'changed' })] }),
    );
    runPortfolioCycle(f);
    expect(await runPortfolioWorkerCycle(f, worker)).toEqual({ status: 'NEEDS_RECONCILIATION' });
    expect(worker).toHaveBeenCalledTimes(1);
  });

  it('rejects a receipt whose stage marker has no verified evidence', async () => {
    const f = fixture();
    runPortfolioCycle(f);
    writeFileSync(
      join(f.runtime, 'ops-002-codex-canary-v1-receipt.json'),
      JSON.stringify({ stage: 'ops-002-codex-canary-v1' }),
    );
    const worker = vi.fn(async () => workerEvidence);
    await expect(runPortfolioWorkerCycle(f, worker)).rejects.toThrow();
    expect(worker).not.toHaveBeenCalled();
  });
  it('runs a fixed validation once and leaves the canonical input unchanged', () => {
    const f = fixture();
    const original = readFileSync(f.backlog, 'utf8');
    expect(runPortfolioCycle(f)).toMatchObject({
      status: 'COMPLETED',
      taskId: 'OPS-002',
      provider: 'local',
      costUsd: 0,
    });
    expect(runPortfolioCycle(f)).toMatchObject({ status: 'IDLE' });
    expect(readFileSync(f.backlog, 'utf8')).toBe(original);
  });
  it('continues past approval gates and rejects unrecognized execution requests', () => {
    const f = fixture([
      task('EXTERNAL-001', { approval_required: true }),
      task('UNKNOWN-002', { command: 'deploy' }),
      task('OPS-002', { command: 'deploy' }),
    ]);
    expect(inspectPortfolio(f).tasks.map((t) => t.status)).toEqual([
      'WAITING_FOR_OWNER',
      'BLOCKED',
      'READY',
    ]);
    expect(runPortfolioCycle(f)).toMatchObject({ status: 'COMPLETED', provider: 'local' });
  });
  it('avoids dependencies, deployment and paused projects', () => {
    const f = fixture([
      task('FINISHED-1', { status: 'DONE_VERIFIED' }),
      task('OPS-002', { dependencies: ['FINISHED-1'], deployment_required: true }),
    ]);
    expect(inspectPortfolio(f).tasks[1]?.status).toBe('WAITING_FOR_OWNER');
    expect(runPortfolioCycle(fixture([task('OPS-002')], ['persiantoolbox'])).status).toBe('IDLE');
  });
  it('persists pause, stop and emergency stop with explicit emergency reset', () => {
    const f = fixture();
    controlPortfolio(f, 'pause');
    expect(runPortfolioCycle(f).status).toBe('PAUSED');
    controlPortfolio(f, 'stop');
    expect(runPortfolioCycle(f).status).toBe('STOPPED');
    controlPortfolio(f, 'emergency-stop');
    expect(() => controlPortfolio(f, 'resume')).toThrow();
    expect(runPortfolioCycle(f).status).toBe('EMERGENCY_STOP');
    controlPortfolio(f, 'clear-emergency');
    expect(runPortfolioCycle(f).status).toBe('STOPPED');
    controlPortfolio(f, 'resume');
    expect(runPortfolioCycle(f).status).toBe('COMPLETED');
  });
  it('rejects malformed JSON, duplicate fingerprints and dependency cycles', () => {
    const f = fixture();
    writeFileSync(f.backlog, 'invalid');
    expect(() => runPortfolioCycle(f)).toThrow();
    expect(() =>
      inspectPortfolio(
        fixture([task('OPS-002'), task('X-001', { duplicate_fingerprint: 'OPS-002' })]),
      ),
    ).toThrow();
    expect(() =>
      inspectPortfolio(
        fixture([
          task('OPS-002', { dependencies: ['X-001'] }),
          task('X-001', { dependencies: ['OPS-002'] }),
        ]),
      ),
    ).toThrow();
  });
  it('excludes worker content from projection and stops on corrupt control state', () => {
    const f = fixture([task('OPS-002', { next_action: 'secret-marker-should-not-leak' })]);
    expect(JSON.stringify(inspectPortfolio(f))).not.toContain('secret-marker');
    controlPortfolio(f, 'pause');
    writeFileSync(join(f.runtime, 'control.json'), 'invalid');
    expect(() => runPortfolioCycle(f)).toThrow();
  });
});
