import type { ImageJob } from '@/services/image-generation/core.mjs';
import { decodeRaster, rasterMime } from '@/shared/utils/raster-image';

const endpoint = '/api/image-generation';
export type Command =
  | { action: 'check' }
  | { action: 'create'; prompt: string; consent: true }
  | { action: 'poll' | 'cancel'; id: string };

export class RequestError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

function validJob(value: unknown): value is ImageJob {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const job = value as Partial<ImageJob>;
  return (
    typeof job.id === 'string' &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(job.id) &&
    typeof job.status === 'string' &&
    ['queued', 'running', 'ready', 'error', 'cancelled'].includes(job.status) &&
    typeof job.stage === 'string' &&
    (job.code === null || typeof job.code === 'string') &&
    Number.isFinite(job.createdAt) &&
    Number.isFinite(job.expiresAt)
  );
}

function options(signal: AbortSignal): RequestInit {
  return { cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) };
}

export async function requestJob(command: Command, signal: AbortSignal) {
  const init = options(signal);
  if (command.action === 'cancel' || command.action === 'create') {
    init.method = 'POST';
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(
      command.action === 'create' ? { ...command, requestId: crypto.randomUUID() } : command,
    );
  }
  const path = command.action === 'poll' ? `${endpoint}?id=${command.id}` : endpoint;
  const res = await fetch(path, init);
  const data = (await res.json()) as { job?: unknown; available?: unknown; code?: unknown } | null;
  const code = typeof data?.code === 'string' ? data.code : 'unavailable';
  if (!res.ok) {
    throw new RequestError(code);
  }
  const job = data?.job;
  if (job !== null && !validJob(job)) {
    throw new RequestError('invalid_response');
  }
  if (command.action === 'check') {
    const available = data?.available === true && data.code === undefined;
    return { job, available, reason: available ? '' : code };
  }
  if (!job || data?.code !== undefined || ('id' in command && job.id !== command.id)) {
    throw new RequestError('invalid_response');
  }
  // Creating another image requires a fresh check, even after a successful submission.
  return { job, available: false, reason: '' };
}

export async function fetchResult(id: string, signal: AbortSignal) {
  const res = await fetch(`${endpoint}?id=${id}&image=1`, options(signal));
  if (!res.ok) {
    throw new RequestError(res.status === 404 ? 'not_found' : 'provider_error');
  }
  const blob = await res.blob();
  if (blob.size < 32 || blob.size > 5 * 1024 * 1024) {
    throw new RequestError('provider_error');
  }
  const type = rasterMime(new Uint8Array(await blob.slice(0, 12).arrayBuffer()));
  if (!type || type !== blob.type) {
    throw new RequestError('provider_error');
  }
  signal.throwIfAborted();
  const url = URL.createObjectURL(blob);
  try {
    const image = await decodeRaster(url, 2048 * 2048);
    if (image.naturalWidth > 2048 || image.naturalHeight > 2048) {
      throw new RequestError('provider_error');
    }
    signal.throwIfAborted();
    const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[type];
    return { id, url, filename: `persiantoolbox-image.${extension}` };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}
