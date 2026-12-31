import type * as Inspection from '../../public/pdf-engine/v1/document-inspection.mjs';
import { afterEach, expect, it, vi } from 'vitest';

const { inspect, run, preparePageDestinations, inspectPageGraph } = vi.hoisted(() => ({
  inspect: vi.fn(),
  run: vi.fn(),
  preparePageDestinations: vi.fn(),
  inspectPageGraph: vi.fn(),
}));
vi.mock('../../public/pdf-engine/v1/runtime/index.js', () => ({ inspect, run }));
vi.mock('../../public/pdf-engine/v1/page-destinations.mjs', () => ({ preparePageDestinations }));
vi.mock('../../public/pdf-engine/v1/document-inspection.mjs', async (importOriginal) => ({
  ...(await importOriginal<typeof Inspection>()),
  inspectPageGraph,
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  vi.resetModules();
});
async function merge() {
  const worker: {
    postMessage: ReturnType<typeof vi.fn>;
    onmessage?: (event: {
      data: { id: string; type: string; files: ArrayBuffer[] };
    }) => Promise<void>;
  } = { postMessage: vi.fn() };
  vi.stubGlobal('self', worker);
  await import('../../public/pdf-engine/v1/document-worker.mjs');
  expect(worker.onmessage).toBeTypeOf('function');
  await worker.onmessage?.({
    data: {
      id: '9',
      type: 'merge',
      files: [new ArrayBuffer(4), new ArrayBuffer(5), new ArrayBuffer(6)],
    },
  });
  expect(worker.postMessage).toHaveBeenCalledOnce();
  return worker.postMessage.mock.calls[0]?.[0];
}
const ok = { pageCount: 1, encrypted: false, warnings: [] };
it.each([
  [{ ...ok, encrypted: true }, 'رمز'],
  [{ ...ok, warnings: ['private parser detail'] }, 'ساختار'],
  [{ ...ok, pageCount: 0 }, 'صفحه'],
] as const)(
  'reports the failed input index for %o without disclosing diagnostics',
  async (info, hint) => {
    inspect.mockResolvedValueOnce(ok).mockResolvedValueOnce(info);
    const response = await merge();
    expect(response).toEqual({
      id: '9',
      type: 'error',
      fileIndex: 1,
      message: expect.stringContaining(hint),
    });
    expect(response.message).not.toContain('private parser');
    expect(run).not.toHaveBeenCalled();
  },
);
it('identifies exceptions from inspecting a later file without exposing its contents', async () => {
  inspect.mockResolvedValueOnce(ok).mockRejectedValueOnce(new Error('private parser detail'));
  const response = await merge();
  expect(response).toEqual({
    id: '9',
    type: 'error',
    fileIndex: 1,
    message: expect.stringMatching(/[آ-ی]/),
  });
  expect(response.message).not.toContain('private parser');
  expect(run).not.toHaveBeenCalled();
});
it('keeps known rewrite safeguards when resolving links for additional files', async () => {
  const { PdfRewriteError } = await import('../../public/pdf-engine/v1/document-inspection.mjs');
  inspect.mockResolvedValue(ok);
  preparePageDestinations
    .mockResolvedValueOnce({ bytes: new Uint8Array(5) })
    .mockRejectedValueOnce(new PdfRewriteError('امضای دیجیتال'));
  expect(await merge()).toEqual({ id: '9', type: 'error', fileIndex: 2, message: 'امضای دیجیتال' });
  expect(run).not.toHaveBeenCalled();
});
it('does not blame any input for a failure of the final assembly', async () => {
  inspect.mockResolvedValue(ok);
  preparePageDestinations.mockResolvedValue({ bytes: new Uint8Array(5) });
  run.mockRejectedValueOnce(new Error('private parser detail'));
  const response = await merge();
  expect(response).toEqual({ id: '9', type: 'error', message: expect.stringMatching(/[آ-ی]/) });
  expect(response.message).not.toContain('private parser');
});
