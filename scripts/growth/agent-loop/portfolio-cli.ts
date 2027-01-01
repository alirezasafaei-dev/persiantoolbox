import { closeSync, existsSync, futimesSync, openSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import {
  controlPortfolio,
  inspectPortfolio,
  runPortfolioBatch,
  runPortfolioCycle,
  runPortfolioWorkerCycle,
  summarizePortfolioReport,
} from './portfolio.js';
import type { PdfCandidate } from './portfolio.js';
import { runCodexWorkerCanary } from './codex-worker-canary.js';

const controls = ['pause', 'resume', 'stop', 'emergency-stop', 'clear-emergency'] as const;
type Control = (typeof controls)[number];

function paths(directory: string, runtime: string) {
  const base = realpathSync(directory);
  let existing = resolve(runtime);
  const suffix: string[] = [];
  while (!existsSync(existing)) {
    suffix.unshift(basename(existing));
    const parent = dirname(existing);
    if (parent === existing) throw new Error('Runtime root unavailable');
    existing = parent;
  }
  const output = join(realpathSync(existing), ...suffix);
  const difference = relative(base, output);
  if (
    !difference ||
    (!isAbsolute(difference) && difference !== '..' && !difference.startsWith('..' + sep))
  ) {
    throw new Error('Runtime must be outside the canonical portfolio directory');
  }
  return {
    backlog: join(base, 'MASTER_BACKLOG.json'),
    state: join(base, 'ACTIVE_STATE.json'),
    runtime: output,
  };
}

export async function runPortfolioCommand(args: string[]): Promise<void> {
  const heartbeat = process.env['ASDEV_SUPERVISOR_HEARTBEAT'];
  if (!heartbeat) return runCommand(args);
  const handle = openSync(heartbeat, 'wx', 0o600);
  const beat = setInterval(() => {
    const now = new Date();
    futimesSync(handle, now, now);
  }, 1000);
  beat.unref();
  try {
    await runCommand(args);
  } finally {
    clearInterval(beat);
    closeSync(handle);
  }
}

async function runCommand(args: string[]): Promise<void> {
  const [action, directory, runtime, extra, base, head, unexpected] = args;
  const batch = action === 'batch' || action === 'scheduler-pilot';
  if (
    !action ||
    !directory ||
    !runtime ||
    unexpected !== undefined ||
    (batch ? args.length !== 6 : args.length > (action === 'worker-run' ? 4 : 3))
  )
    throw new Error('Invalid portfolio arguments');
  const input = paths(directory, runtime);
  const emit = (value: unknown) => console.log(JSON.stringify(value));
  if (
    action === 'status' ||
    action === 'queue' ||
    action === 'providers' ||
    action === 'doctor' ||
    action === 'budget' ||
    action === 'approvals'
  ) {
    emit(inspectPortfolio(input));
    return;
  }
  if (controls.includes(action as Control)) {
    emit({ status: controlPortfolio(input, action as Control) });
    return;
  }
  if (action === 'daily' || action === 'weekly') {
    const status = summarizePortfolioReport(input, action);
    const byStatus = new Map<string, number>();
    for (const task of status.tasks) {
      byStatus.set(task.status, (byStatus.get(task.status) ?? 0) + 1);
    }
    const labels: Record<string, string> = {
      RECORDED: 'اعتبارسنجی ثبت‌شده',
      READY: 'آماده اعتبارسنجی',
      CLAIMED: 'دارای claim',
      WAITING_FOR_OWNER: 'منتظر تصمیم مالک',
      BLOCKED: 'مسدود در مسیر intake',
      SKIPPED: 'خارج از اجرای این چرخه',
    };
    console.log(action === 'daily' ? '# وضعیت روزانه سبد' : '# خلاصه مرور هفتگی سبد');
    console.log('');
    console.log(`بازه UTC از ${status.fromUtc} تا ${status.throughUtc}`);
    console.log('حالت اجرا ' + status.mode);
    for (const [key, count] of byStatus) console.log('- ' + labels[key] + ' · ' + count);
    console.log('- وضعیت مرحله آزمایشی Codex ' + status.worker);
    console.log('- وضعیت آزمون Scheduler ' + status.schedulerWorker);
    console.log('- تلاش باقی‌مانده Codex در روز UTC ' + status.codexBudget.remainingAttempts);
    console.log('- شناسه‌های منتظر مالک ' + (status.waitingForOwner.join('، ') || 'هیچ‌کدام'));
    console.log('- رسیدهای معتبر Codex در بازه ' + status.workerRuns.length);
    for (const run of status.workerRuns) {
      console.log(`  - ${run.taskId} · ${run.profile} · ${run.completedAt}`);
    }
    console.log('- رسیدهای بررسی Git برای PDF در بازه ' + status.pdfRuns.length);
    for (const run of status.pdfRuns) {
      console.log(`  - ${run.taskId} · ${run.head.slice(0, 8)} · ${run.completedAt}`);
    }
    console.log(
      `- توکن ثبت‌شده · ورودی ${status.usage.inputTokens}، کش ${status.usage.cachedInputTokens}، خروجی ${status.usage.outputTokens}`,
    );
    console.log('- مبلغ واقعی صورتحساب اشتراک · UNKNOWN');
    console.log('- KPI، CI و نسخه زنده از پرونده پروژه‌ها بررسی شوند.');
    return;
  }
  if (action === 'worker-run' || batch) {
    if (!extra || !isAbsolute(extra) || basename(extra).toLowerCase() !== 'codex.exe')
      throw new Error('Codex worker requires an explicit absolute executable');
    const controller = new AbortController();
    const interrupt = () => controller.abort();
    process.once('SIGINT', interrupt);
    process.once('SIGTERM', interrupt);
    const observe = setInterval(() => {
      try {
        if (inspectPortfolio(input).mode !== 'RUNNING') controller.abort();
      } catch {
        controller.abort();
      }
    }, 500);
    try {
      const profile = action === 'scheduler-pilot' ? 'scheduler' : 'operator';
      const runWorker = () =>
        runCodexWorkerCanary(extra, input.runtime, controller.signal, profile);
      if (batch && base && head) {
        const result = await runPortfolioBatch(
          input,
          runWorker,
          { base, head },
          verifyPdf,
          controller.signal,
          profile,
        );
        emit(result);
        if (
          profile === 'scheduler' &&
          (result.worker !== 'WORKER_VERIFIED' || result.pdf !== 'PDF_DIFF_VERIFIED')
        )
          process.exitCode = 1;
      } else if (action === 'worker-run')
        emit(await runPortfolioWorkerCycle(input, runWorker, controller.signal));
      else throw new Error('PDF candidate arguments are required');
    } finally {
      clearInterval(observe);
      process.off('SIGINT', interrupt);
      process.off('SIGTERM', interrupt);
    }
    return;
  }

  if (action === 'run') {
    emit(runPortfolioCycle(input));
    return;
  }
  if (action === 'poll') {
    const stop = new AbortController();
    const interrupt = () => stop.abort();
    process.on('SIGINT', interrupt);
    process.on('SIGTERM', interrupt);
    try {
      for (let cycle = 0; cycle < 20 && !stop.signal.aborted; cycle += 1) {
        const result = runPortfolioCycle(input);
        emit(result);
        if (result.status !== 'COMPLETED' && result.status !== 'IDLE') break;
        if (cycle < 19) await delay(15_000, undefined, { signal: stop.signal });
      }
    } catch (error) {
      if (!stop.signal.aborted) throw error;
    } finally {
      process.off('SIGINT', interrupt);
      process.off('SIGTERM', interrupt);
    }
    return;
  }
  throw new Error('Unknown portfolio action');
}
import { execFileSync } from 'node:child_process';

function verifyPdf(candidate: PdfCandidate): PdfCandidate {
  const git = (args: string[]) =>
    execFileSync('git', args, {
      cwd: process.cwd(),
      encoding: 'utf8',
      timeout: 10_000,
      maxBuffer: 32_000,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  for (const id of [candidate.base, candidate.head]) {
    if (git(['cat-file', '-t', id]).trim() !== 'commit') throw new Error('Invalid commit type');
  }
  git(['diff', '--check', '--no-ext-diff', '--no-textconv', candidate.base, candidate.head, '--']);
  return candidate;
}
