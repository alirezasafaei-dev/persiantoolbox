import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { runPortfolioCommand } from '../../scripts/growth/agent-loop/portfolio-cli.js';
import { runPortfolioBatch } from '../../scripts/growth/agent-loop/portfolio.js';

vi.mock('../../scripts/growth/agent-loop/portfolio.js', () => ({
  runPortfolioBatch: vi.fn(),
}));

describe('scheduled portfolio pilot exit status', () => {
  it.each([
    ['NEEDS_RECONCILIATION', 1],
    ['WORKER_VERIFIED', undefined],
  ])('reports Scheduler status for %s', async (worker, expected) => {
    const root = mkdtempSync(join(tmpdir(), 'portfolio-cli-'));
    const canonical = join(root, 'canonical');
    mkdirSync(canonical);
    const prior = process.exitCode;
    const output = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.mocked(runPortfolioBatch).mockResolvedValue({
      intake: 'IDLE',
      worker,
      workerProfile: 'scheduler',
      pdf: 'PDF_DIFF_VERIFIED',
    } as Awaited<ReturnType<typeof runPortfolioBatch>>);
    try {
      process.exitCode = undefined;
      await runPortfolioCommand([
        'scheduler-pilot',
        canonical,
        join(root, 'runtime'),
        join(root, 'codex.exe'),
        'a'.repeat(40),
        'b'.repeat(40),
      ]);
      expect(process.exitCode).toBe(expected);
    } finally {
      process.exitCode = prior;
      output.mockRestore();
      rmSync(root, { recursive: true, force: true });
    }
  });
});
