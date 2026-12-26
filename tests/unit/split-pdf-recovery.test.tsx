import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import SplitPdfPage from '@/features/pdf-tools/split/split-pdf';

const { countPages, split, track } = vi.hoisted(() => ({
  countPages: vi.fn(),
  split: vi.fn(),
  track: vi.fn(),
}));

vi.mock('@/features/pdf-tools/workerClient', () => ({
  createPdfWorkerClient: () => ({ countPages, split, terminate: vi.fn() }),
}));
vi.mock('@/lib/analytics/trackSplitPdfOutcome', () => ({ trackSplitPdfOutcome: track }));
vi.mock('@/components/features/history/RecentHistoryCard', () => ({ default: () => null }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function setup() {
  render(<SplitPdfPage />);
  const input = screen.getByLabelText('انتخاب فایل PDF');
  const size = screen.getByLabelText('تعداد صفحات هر بخش');
  const submit = screen.getByRole('button', { name: 'تقسیم صفحات' });
  const edit = (value: string) => fireEvent.change(size, { target: { value } });
  const choose = (file: File) => fireEvent.change(input, { target: { files: [file] } });
  const select = async (pages: number) => {
    const file = new File(['test'], 'example.pdf', { type: 'application/pdf' });
    Object.defineProperty(file, 'arrayBuffer', { value: async () => new ArrayBuffer(4) });
    countPages.mockResolvedValueOnce(pages);
    choose(file);
    await screen.findByText(/example\.pdf/);
  };
  return { input, size, submit, edit, choose, select };
}

it('previews the final section and clears only the corrected page-size error', async () => {
  const { input, size, submit, edit, select } = setup();
  await select(5);
  for (const value of ['۵', '0', '۱٫۵', '-2', '1e1', '']) {
    edit(value);
    expect(submit).toBeDisabled();
    expect(input).toHaveAttribute('aria-invalid', 'false');
    expect(size).toHaveAttribute('aria-invalid', 'true');
    expect(size).toHaveAccessibleDescription(/۱ تا ۴/);
  }
  edit('۲');
  expect(size).toHaveAttribute('aria-invalid', 'false');
  expect(size).toHaveAccessibleDescription(/۳ فایل.*بخش آخر ۱ صفحه/);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(submit).toBeEnabled();
  expect(split).not.toHaveBeenCalled();
  expect(track).not.toHaveBeenCalled();
});

it('offers the smallest valid size when a split would exceed 100 files', async () => {
  const { submit, size, edit, select } = setup();
  await select(101);
  expect(size).toHaveAccessibleDescription(/۲ تا ۱۰۰ صفحه/);
  expect(submit).toBeDisabled();
  edit('٢');
  expect(size).toHaveAccessibleDescription(/۵۱ فایل.*بخش آخر ۱ صفحه/);
  await select(200);
  expect(size).toHaveAccessibleDescription(/۱۰۰ فایل.*بخش آخر ۲ صفحه/);
  expect(submit).toBeEnabled();
  await select(201);
  expect(size).toHaveAccessibleDescription(/۳ تا ۲۰۰ صفحه/);
  expect(submit).toBeDisabled();
});

it('directs a single-page PDF back to file selection and removes the stale alert on reset', async () => {
  const { input, size, edit, submit, select } = setup();
  await select(1);
  edit('۱');
  expect(input).toHaveAccessibleDescription(/فقط یک صفحه/);
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(size).toHaveAttribute('aria-invalid', 'false');
  expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'تغییر فایل' }));
  expect(input).toHaveAttribute('aria-invalid', 'false');
  expect(screen.queryByRole('alert')).toBeNull();
  await select(2);
  expect(submit).toBeEnabled();
  edit('۲');
  expect(size).toHaveAccessibleDescription(/برای هر بخش ۱ صفحه/);
  expect(track).not.toHaveBeenCalled();
});

it('skips counting a late read after the user clears the pending selection', async () => {
  const { choose, submit } = setup();
  let finishRead: () => void;
  const pending = new Promise<ArrayBuffer>((resolve) => {
    finishRead = () => resolve(new ArrayBuffer(4));
  });
  const file = new File(['test'], 'old.pdf', { type: 'application/pdf' });
  Object.defineProperty(file, 'arrayBuffer', { value: () => pending });
  choose(file);
  expect(screen.getByRole('status')).toHaveTextContent('شمارش');
  expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'تغییر فایل' }));
  await act(async () => {
    finishRead();
    await pending;
  });
  expect(screen.queryByRole('status')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(countPages).not.toHaveBeenCalled();
  expect(track).not.toHaveBeenCalled();
});

it('does not blame the part size for a file error or either input for a processing failure', async () => {
  const { input, size, submit, select, edit, choose } = setup();
  choose(new File([], 'empty.pdf', { type: 'application/pdf' }));
  edit('۲');
  expect(input).toHaveAccessibleDescription(/غیرخالی/);
  expect(size).toHaveAttribute('aria-invalid', 'false');
  expect(submit).toBeDisabled();
  expect(track).not.toHaveBeenCalled();

  await select(4);
  split.mockRejectedValueOnce(new Error('ساخت فایل انجام نشد.'));
  fireEvent.click(submit);
  expect(await screen.findByRole('alert')).toHaveTextContent('ساخت فایل انجام نشد.');
  expect(input).toHaveAttribute('aria-invalid', 'false');
  expect(size).toHaveAttribute('aria-invalid', 'false');
  expect(track.mock.calls).toEqual([['tool_start'], ['tool_error']]);
  fireEvent.click(screen.getByRole('button', { name: 'تغییر فایل' }));
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByText(/example\.pdf/)).toBeNull();
});
