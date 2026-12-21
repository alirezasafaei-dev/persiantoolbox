import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCli } from '@/scripts/ai/ask';
import { saveVapidKeys } from '@/scripts/generate-vapid-keys.mjs';

vi.mock('web-push', () => ({
  default: {
    generateVAPIDKeys: () => ({ publicKey: 'public-fixture', privateKey: 'private-fixture' }),
  },
}));

const out = vi.fn();
const err = vi.fn();
const fetchMock = vi.fn();

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(out);
  vi.spyOn(console, 'error').mockImplementation(err);
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('OPENAI_API_KEY', 'fixture');
  vi.stubEnv('DEEPSEEK_API_KEY', 'fixture');
  vi.stubEnv('OPENAI_MODEL', 'fixture-model');
  vi.stubEnv('DEEPSEEK_MODEL', 'fallback-model');
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe('AI CLI diagnostics', () => {
  it('does not print provider responses or rejected inputs on failure', async () => {
    const json = vi.fn().mockResolvedValue({ error: 'rejected-input' });
    fetchMock.mockResolvedValueOnce({ ok: false, status: 429, json });
    expect(
      await runCli(['--no-cache', '--providers=unlisted-input,openai', 'question-input']),
    ).toBe(1);
    expect(json).not.toHaveBeenCalled();
    expect(err.mock.calls.flat().join(' ')).toContain('429');
    expect(err.mock.calls.flat().join(' ')).not.toMatch(/input|fixture/);
    expect(out).not.toHaveBeenCalled();
  });

  it('keeps transport details private and respects no-cache on fallback', async () => {
    fetchMock.mockRejectedValueOnce(new Error('private-detail')).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'answer' } }] }),
    });
    expect(
      await runCli([
        '--no-cache',
        '--cache-file=.',
        '--json',
        '--providers=openai,deepseek',
        'question',
      ]),
    ).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(out.mock.calls[0]?.[0])).toMatchObject({
      text: 'answer',
      provider: 'DeepSeek',
    });
    expect(err).toHaveBeenCalledTimes(1);
    expect(err.mock.calls.flat().join(' ')).not.toContain('private-detail');
  });

  it('does not forward the prompt when the local cache cannot be written', async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-cli-'));
    const blocked = path.join(home, 'not-a-directory');
    fs.writeFileSync(blocked, 'fixture');
    try {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ choices: [{ message: { content: 'local-answer' } }] }),
      });
      const code = await runCli([
        '--providers=openai,deepseek',
        `--cache-file=${path.join(blocked, 'cache')}`,
        'question',
      ]);
      expect(code).toBe(0);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(out.mock.calls.flat()).toContain('local-answer');
      expect(err.mock.calls.flat().join(' ')).not.toContain(home);
    } finally {
      fs.rmSync(blocked);
      fs.rmdirSync(home);
    }
  });

  it('reports missing settings and invalid numeric options without making a request', async () => {
    vi.stubEnv('OPENAI_API_KEY', undefined);
    expect(await runCli(['--no-cache', '--providers=openai', 'question'])).toBe(1);
    expect(await runCli(['--temp=bad-input', 'question'])).toBe(1);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(err.mock.calls.flat().join(' ')).not.toMatch(/bad-input|OPENAI_API_KEY/);
  });
});

describe('VAPID CLI', () => {
  it('creates a private file outside the checkout and never overwrites a previous pair', () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-vapid-'));
    const file = path.join(home, '.persiantoolbox', 'vapid.env');
    try {
      expect(saveVapidKeys(home)).toBe(0);
      const initial = fs.readFileSync(file, 'utf8');
      expect(initial).toContain('VAPID_PRIVATE_KEY="private-fixture"');
      expect(initial).toContain('VAPID_PUBLIC_KEY="public-fixture"');
      if (process.platform !== 'win32') expect(fs.statSync(file).mode & 0o777).toBe(0o600);
      fs.writeFileSync(file, 'keep existing file');
      expect(saveVapidKeys(home)).toBe(1);
      expect(fs.readFileSync(file, 'utf8')).toBe('keep existing file');
      expect([...out.mock.calls, ...err.mock.calls].flat().join(' ')).not.toContain('fixture');
    } finally {
      fs.rmSync(file, { force: true });
      if (fs.existsSync(path.dirname(file))) fs.rmdirSync(path.dirname(file));
      fs.rmdirSync(home);
    }
  });
});
