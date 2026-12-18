import { spawn } from 'node:child_process';
import { isAbsolute, join } from 'node:path';

export function runBoundedWorker(
  executable: string,
  args: string[],
  cwd: string,
  env: Record<string, string | undefined>,
  timeoutMs: number,
  signal?: AbortSignal,
  channel: 'stdout' | 'stderr' = 'stdout',
): Promise<{ code: number; stdout: string }> {
  if (
    !isAbsolute(executable) ||
    !isAbsolute(cwd) ||
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 120_000
  ) {
    return Promise.reject(new Error('Invalid worker process configuration'));
  }
  if (signal?.aborted) return Promise.reject(new Error('Worker cancelled'));

  return new Promise((resolve, reject) => {
    const windows = process.platform === 'win32';
    const child = spawn(executable, args, {
      cwd,
      env: { NODE_ENV: 'production', ...env },
      shell: false,
      windowsHide: true,
      detached: !windows,
      stdio: [
        'ignore',
        channel === 'stdout' ? 'pipe' : 'ignore',
        channel === 'stderr' ? 'pipe' : 'ignore',
      ],
    });
    const output = (channel === 'stdout' ? child.stdout : child.stderr)!;
    const stdout: Buffer[] = [];
    let bytes = 0;
    let failure: Error | undefined;
    let forceTimer: ReturnType<typeof setTimeout> | undefined;

    const stop = (reason: string) => {
      if (failure) return;
      failure = new Error(reason);
      if (child.pid !== undefined) {
        if (windows) {
          const taskkill = join(
            process.env['SystemRoot'] ?? 'C:\\Windows',
            'System32',
            'taskkill.exe',
          );
          const killer = spawn(taskkill, ['/PID', String(child.pid), '/T', '/F'], {
            shell: false,
            windowsHide: true,
            stdio: 'ignore',
          });
          killer.on('error', () => child.kill('SIGKILL'));
          killer.on('exit', (code) => {
            if (code !== 0) child.kill('SIGKILL');
          });
        } else {
          try {
            process.kill(-child.pid, 'SIGKILL');
          } catch {
            child.kill('SIGKILL');
          }
        }
      }
      forceTimer = setTimeout(() => {
        cleanup();
        output.destroy();
        child.unref();
        reject(new Error(reason + '; child exit could not be confirmed'));
      }, 2000);
    };

    const cancel = () => stop('Worker cancelled');
    const deadline = setTimeout(() => stop('Worker deadline exceeded'), timeoutMs);
    const cleanup = () => {
      clearTimeout(deadline);
      clearTimeout(forceTimer);
      signal?.removeEventListener('abort', cancel);
    };
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) cancel();
    output.on('data', (chunk: Buffer) => {
      if (failure) return;
      bytes += chunk.length;
      if (bytes > 256_000) stop('Worker output limit exceeded');
      else stdout.push(chunk);
    });
    child.once('error', () => {
      cleanup();
      reject(failure ?? new Error('Worker process could not start'));
    });
    child.once('close', (code) => {
      cleanup();
      if (failure) reject(failure);
      else resolve({ code: code ?? -1, stdout: Buffer.concat(stdout).toString('utf8') });
    });
  });
}
