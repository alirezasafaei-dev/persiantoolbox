import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import PdfToImage from '@/features/pdf-tools/convert/pdf-to-image';

const { archive, pause, history } = vi.hoisted(() => ({
  archive: vi.fn(),
  pause: vi.fn(),
  history: vi.fn(),
}));
vi.mock('@/features/pdf-tools/lazy-deps', () => ({
  pdfJsDocumentOptions: {},
  setupPdfWorker: async () => {},
  loadPdfJs: async () => ({
    getDocument: () => ({
      destroy: async () => {},
      promise: Promise.resolve({
        numPages: 1,
        getPage: async () => ({
          cleanup: () => {},
          getViewport: () => ({ width: 10, height: 10 }),
          render: () => ({ promise: Promise.resolve(), cancel: () => {} }),
        }),
      }),
    }),
  }),
  loadJsZip: async () =>
    class {
      file() {}
      generateInternalStream() {
        return { accumulate: archive, pause };
      }
    },
}));
vi.mock('@/shared/history/recordHistory', () => ({ recordHistory: history }));
vi.mock('@/components/features/history/RecentHistoryCard', () => ({ default: () => null }));

const create = vi.fn();
const revoke = vi.fn();
const NativeURL = URL;
const prepare = 'آماده‌سازی ZIP';
const ready = 'دانلود فایل ZIP';
const button = (name: string) => screen.getByRole('button', { name });
const link = (name: string) => screen.queryByRole('link', { name });
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal(
    'URL',
    class extends NativeURL {
      static override createObjectURL = create;
      static override revokeObjectURL = revoke;
    },
  );
  let n = 0;
  create.mockImplementation(() => `blob:image-${++n}`);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    {} as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((send) =>
    send(new Blob(['image'], { type: 'image/png' })),
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function renderImage() {
  const view = render(<PdfToImage />);
  const file = Object.assign(new File(['%PDF-'], 'pages.pdf', { type: 'application/pdf' }), {
    arrayBuffer: async () => new ArrayBuffer(5),
  });
  fireEvent.change(screen.getByLabelText('انتخاب فایل PDF'), { target: { files: [file] } });
  await screen.findByText(/pages\.pdf/);
  fireEvent.click(button('تبدیل به تصویر'));
  await screen.findByRole('link', { name: 'دانلود' });
  return view;
}

it('cancels only ZIP creation, restores focus and rejects a late result after retry', async () => {
  let finish!: (b: Blob) => void;
  archive
    .mockReturnValueOnce(
      new Promise<Blob>((resolve) => {
        finish = resolve;
      }),
    )
    .mockResolvedValueOnce(new Blob(['new']));
  await renderImage();
  expect(link(ready)).toBeNull();
  fireEvent.click(button(prepare));
  await waitFor(() => expect(archive).toHaveBeenCalledOnce());
  expect(screen.getByLabelText('فرمت خروجی')).toBeDisabled();
  fireEvent.click(button('لغو آماده‌سازی ZIP'));
  expect(pause).toHaveBeenCalled();
  expect(button(prepare)).toHaveFocus();
  expect(link('دانلود')).toBeVisible();
  expect(link(ready)).toBeNull();
  fireEvent.click(button(prepare));
  await screen.findByRole('link', { name: ready });
  expect(history).not.toHaveBeenCalled();
  await act(async () => finish(new Blob(['old'])));
  expect(create).toHaveBeenCalledTimes(2);
  expect(link(ready)).toHaveAttribute('href', 'blob:image-2');
  fireEvent.click(screen.getByRole('link', { name: ready }));
  expect(history).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText('فرمت خروجی'), { target: { value: 'jpeg' } });
  expect(link(ready)).toBeNull();
  expect(link('دانلود')).toBeNull();
  expect(revoke).toHaveBeenCalledWith('blob:image-1');
  expect(revoke).toHaveBeenCalledWith('blob:image-2');
});
it('does not expose archive internals or publish an abandoned ZIP', async () => {
  let finish!: (b: Blob) => void;
  archive.mockRejectedValueOnce(new Error('raw JSZip failure')).mockReturnValueOnce(
    new Promise<Blob>((resolve) => {
      finish = resolve;
    }),
  );
  const view = await renderImage();
  fireEvent.click(button(prepare));
  await screen.findByRole('alert');
  expect(screen.getByRole('alert')).toHaveTextContent('ZIP');
  expect(screen.getByRole('alert')).not.toHaveTextContent('raw JSZip failure');
  expect(link('دانلود')).toBeVisible();
  fireEvent.click(button(prepare));
  await waitFor(() => expect(archive).toHaveBeenCalledTimes(2));
  view.unmount();
  expect(pause).toHaveBeenCalled();
  await act(async () => finish(new Blob(['old'])));
  expect(create).toHaveBeenCalledTimes(1);
  expect(revoke).toHaveBeenCalledWith('blob:image-1');
  expect(history).not.toHaveBeenCalled();
});
