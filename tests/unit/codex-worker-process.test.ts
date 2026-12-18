import { describe, expect, it } from 'vitest';
import { runBoundedWorker } from '../../scripts/growth/agent-loop/codex-worker-process.js';

describe('bounded worker process', () => {
  it('collects output without importing the parent environment', async () => {
    const result = await runBoundedWorker(
      process.execPath,
      ['-e', 'process.stdout.write(typeof process.env.ASDEV_TEST_SECRET)'],
      process.cwd(),
      {},
      3000,
    );
    expect(result).toEqual({ code: 0, stdout: 'undefined' });
  });

  it('rejects a live process that exceeds its deadline', async () => {
    await expect(
      runBoundedWorker(
        process.execPath,
        ['-e', 'setInterval(() => {}, 1000)'],
        process.cwd(),
        {},
        300,
      ),
    ).rejects.toThrow('deadline');
  });

  it('rejects output over the cap', async () => {
    await expect(
      runBoundedWorker(
        process.execPath,
        ['-e', 'process.stdout.write("x".repeat(300000))'],
        process.cwd(),
        {},
        3000,
      ),
    ).rejects.toThrow('output limit');
  });

  it('cancels a worker after starting it', async () => {
    const stop = new AbortController();
    const run = runBoundedWorker(
      process.execPath,
      ['-e', 'setInterval(() => {}, 1000)'],
      process.cwd(),
      {},
      3000,
      stop.signal,
    );
    const timer = setTimeout(() => stop.abort(), 200);
    try {
      await expect(run).rejects.toThrow(/^Worker cancelled$/);
    } finally {
      clearTimeout(timer);
    }
  });

  it('can be cancelled and does not enter a pre-cancelled process', async () => {
    const stop = new AbortController();
    stop.abort();
    await expect(
      runBoundedWorker(
        process.execPath,
        ['-e', 'process.exit(1)'],
        process.cwd(),
        {},
        3000,
        stop.signal,
      ),
    ).rejects.toThrow('cancelled');
  });
});
