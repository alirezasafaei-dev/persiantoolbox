import type * as WorkerClient from '@/features/pdf-tools/workerClient';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Extract from '@/features/pdf-tools/extract/extract-pages';
import Merge from '@/features/pdf-tools/merge/merge-pdf';
import Compress from '@/features/pdf-tools/compress/compress-pdf';
import { PdfWorkerTaskError } from '@/features/pdf-tools/workerClient';

const { request, count, record, track, cancel, terminate } = vi.hoisted(() => ({
  request: vi.fn(),
  count: vi.fn(),
  record: vi.fn(),
  track: vi.fn(),
  cancel: vi.fn(),
  terminate: vi.fn(),
}));
vi.mock('@/features/pdf-tools/workerClient', async (importOriginal) => ({
  ...(await importOriginal<typeof WorkerClient>()),
  createPdfWorkerClient: () => ({ request, countPages: count, cancel, terminate }),
}));
vi.mock('@/shared/analytics/events', () => ({
  trackAnalyticsEvent: track,
  ANALYTICS_EVENTS: { TOOL_COMPLETE: 'tool_complete' },
}));
vi.mock('@/shared/history/recordHistory', () => ({ recordHistory: record }));
vi.mock('@/components/features/history/RecentHistoryCard', () => ({ default: () => null }));

const download = vi.fn();
const release = vi.fn();
const NativeURL = URL;
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal(
    'URL',
    class extends NativeURL {
      static override createObjectURL = download;
      static override revokeObjectURL = release;
    },
  );
  let n = 0;
  download.mockImplementation(() => `blob:qa-${++n}`);
  request.mockResolvedValue({ buffer: new ArrayBuffer(4) });
  count.mockResolvedValue(4);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const file = (name: string, read = async () => new ArrayBuffer(5)) =>
  Object.assign(new File(['%PDF-'], name, { type: 'application/pdf' }), { arrayBuffer: read });
const picker = () => screen.getByLabelText('انتخاب فایل PDF');
const choose = (...files: File[]) => fireEvent.change(picker(), { target: { files } });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
function pending<T>() {
  let finish!: (value: T) => void;
  const promise = new Promise<T>((resolve) => {
    finish = resolve;
  });
  return { promise, finish };
}

describe('extract readiness and page order', () => {
  const run = 'استخراج صفحات';
  const field = () => screen.getByLabelText('صفحات مورد نظر');
  const edit = (value: string) => fireEvent.change(field(), { target: { value } });
  it('does not enable extraction before counting, and ignores a replaced late read', async () => {
    render(<Extract />);
    expect(button(run)).toBeDisabled();
    const slow = pending<ArrayBuffer>();
    choose(file('slow.pdf', () => slow.promise));
    expect(button(run)).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent(/بررسی|خواندن/);
    expect(picker()).toBeEnabled();
    choose(file('chosen.pdf'));
    await screen.findByText(/chosen\.pdf/);
    expect(button(run)).toBeEnabled();
    await act(async () => slow.finish(new ArrayBuffer(5)));
    expect(count).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/slow\.pdf/)).toBeNull();
    expect(document.getElementById('extract-pages-error')).toBeNull();
  });
  it('cancels an outstanding count and never restores the discarded selection', async () => {
    render(<Extract />);
    const late = pending<number>();
    count.mockReturnValueOnce(late.promise);
    choose(file('waiting.pdf'));
    await waitFor(() => expect(count).toHaveBeenCalledTimes(1));
    expect(button(run)).toBeDisabled();
    click('تغییر فایل');
    expect(cancel).toHaveBeenCalled();
    await act(async () => late.finish(2));
    expect(screen.queryByText(/waiting\.pdf/)).toBeNull();
    expect(button(run)).toBeDisabled();
  });
  it('keeps file errors separate from corrected ranges, explains sorting and expires output on edit', async () => {
    render(<Extract />);
    count.mockRejectedValueOnce(new Error('raw parser position'));
    choose(file('bad.pdf'));
    await waitFor(() => {
      const el = document.getElementById('extract-pages-error');
      expect(el).toHaveAttribute('role', 'alert');
      return el;
    });
    expect(document.getElementById('extract-pages-error')).not.toHaveTextContent('raw parser');
    expect(picker()).toHaveAttribute('aria-invalid', 'true');
    expect(field()).not.toHaveAttribute('aria-invalid', 'true');
    edit('۱');
    expect(document.getElementById('extract-pages-error')).toBeVisible();
    choose(file('ok.pdf'));
    await screen.findByText(/ok\.pdf/);
    expect(document.getElementById('extract-pages-error')).toBeNull();
    edit('۹');
    click(run);
    await waitFor(() => {
      const el = document.getElementById('extract-pages-error');
      expect(el).toHaveAttribute('role', 'alert');
      return el;
    });
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(picker()).not.toHaveAttribute('aria-invalid', 'true');
    edit('۴،۲،۲');
    expect(document.getElementById('extract-pages-error')).toBeNull();
    expect(document.getElementById('extract-pages-help')).toHaveTextContent(/تکرار/);
    expect(document.getElementById('extract-pages-help')).toHaveTextContent(
      /صعودی|از کوچک به بزرگ/,
    );
    click(run);
    await screen.findByRole('link');
    expect(request.mock.calls[0]?.[0].pages).toEqual([1, 3]);
    edit('۲');
    expect(screen.queryByRole('link')).toBeNull();
    expect(release).toHaveBeenCalledWith('blob:qa-1');
  });
});

describe('merge feedback follows the current ordered batch', () => {
  const run = 'ادغام PDF';
  it('identifies the unreadable file by position without passing file names to the worker', async () => {
    render(<Merge />);
    request.mockRejectedValueOnce(new PdfWorkerTaskError('فایل خوانا نیست.', 1));
    choose(file('first.pdf'), file('bad.pdf'), file('last.pdf'));
    click(run);
    const problem = await waitFor(() => {
      const el = document.getElementById('merge-pdf-error');
      expect(el).toHaveAttribute('role', 'alert');
      return el;
    });
    expect(problem).toHaveTextContent('bad.pdf');
    expect(problem).toHaveTextContent('فایل خوانا نیست.');
    expect(JSON.stringify(request.mock.calls[0]?.[0])).not.toContain('.pdf');
    expect(screen.queryByRole('link')).toBeNull();
    const remove = screen.getAllByRole('button', { name: 'حذف' })[1];
    if (!remove) throw new Error('Missing second remove action');
    fireEvent.click(remove);
    expect(document.getElementById('merge-pdf-error')).toBeNull();
    click(run);
    await screen.findByRole('link');
    expect(request.mock.calls[1]?.[0].files).toHaveLength(2);
    const move = screen.getAllByRole('button', { name: 'انتقال به پایین' })[0];
    if (!move) throw new Error('Missing move action');
    fireEvent.click(move);
    expect(screen.queryByRole('link')).toBeNull();
    expect(release).toHaveBeenCalledWith('blob:qa-1');
  });
  it('locks list mutations while reading, reports a local read error without raw details and recovers', async () => {
    render(<Merge />);
    const delayed = pending<ArrayBuffer>();
    choose(
      file('first.pdf', () => delayed.promise),
      file('second.pdf'),
    );
    click(run);
    expect(picker()).toBeDisabled();
    for (const b of screen.getAllByRole('button', { name: /حذف|انتقال|پاک کردن/ }))
      expect(b).toBeDisabled();
    await act(async () => delayed.finish(new ArrayBuffer(7)));
    await screen.findByRole('link');
    choose(
      file('third.pdf', async () => {
        throw new Error('disk read detail');
      }),
    );
    expect(screen.queryByRole('link')).toBeNull();
    click(run);
    const alert = await waitFor(() => {
      const el = document.getElementById('merge-pdf-error');
      expect(el).toHaveAttribute('role', 'alert');
      return el;
    });
    expect(alert).toHaveTextContent('third.pdf');
    expect(alert).not.toHaveTextContent('disk read detail');
    click('پاک کردن لیست');
    expect(document.getElementById('merge-pdf-error')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
describe('partial compression', () => {
  it('continues after a local read failure and retires a previous download when retry fails', async () => {
    render(<Compress />);
    const read = vi
      .fn()
      .mockResolvedValueOnce(new ArrayBuffer(5))
      .mockRejectedValue(new Error('device detail'));
    choose(file('first.pdf'), file('second.pdf', read), file('last.pdf'));
    click(/فشرده سازی 3 فایل/);
    await waitFor(() => expect(screen.getAllByRole('link', { name: 'دانلود' })).toHaveLength(3));
    click(/فشرده سازی 3 فایل/);
    await waitFor(() => expect(track).toHaveBeenCalledTimes(2));
    expect(screen.getAllByRole('link', { name: 'دانلود' })).toHaveLength(2);
    expect(screen.getByText(/خواندن/, { selector: '[role="alert"]' })).toHaveTextContent(/خواندن/);
    expect(screen.getByText(/خواندن/, { selector: '[role="alert"]' })).not.toHaveTextContent(
      'device detail',
    );
    expect(track.mock.calls[1]?.[1].file_count).toBe(2);
    expect(record.mock.calls[1]?.[0].outputSummary).toContain('2');
    expect(release).toHaveBeenCalledWith('blob:qa-2');
  });
});
