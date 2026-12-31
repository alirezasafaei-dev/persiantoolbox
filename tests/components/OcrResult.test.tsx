import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PersianOcr from '@/components/features/pdf-tools/PersianOcr';
import { ToastContext } from '@/shared/ui/toast-context';
import { writeClipboardText } from '@/shared/utils/clipboard';

vi.mock('@/shared/utils/clipboard', () => ({ writeClipboardText: vi.fn() }));

const workers: TestWorker[] = [];
class TestWorker {
  constructor() {
    workers.push(this);
  }
  postMessage = vi.fn();
  terminate = vi.fn();
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  send(data: unknown) {
    act(() => this.onmessage?.({ data }));
  }
}

const button = (name: string) => screen.getByRole('button', { name });
function select(name: string, type = 'image/png') {
  fireEvent.change(screen.getByLabelText('انتخاب فایل تصویری'), {
    target: { files: [new File(['synthetic'], name, { type })] },
  });
}
function start() {
  fireEvent.click(button('استخراج متن'));
  const worker = workers.at(-1);
  if (!worker) throw new Error('Missing cancellable worker');
  return worker;
}

beforeEach(async () => {
  vi.stubGlobal('Worker', TestWorker);
  render(
    <ToastContext.Provider value={{ showToast: vi.fn() }}>
      <PersianOcr />
    </ToastContext.Provider>,
  );
  select('first.png');
  await screen.findByText('first.png');
});

afterEach(() => {
  cleanup();
  workers.length = 0;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('local OCR job and output', () => {
  it('drops the previous selection and actions on an invalid file', () => {
    select('bad.txt', 'text/plain');
    expect(screen.getByRole('alert')).toHaveTextContent('فایل تصویری');
    expect(screen.queryByText('first.png')).not.toBeInTheDocument();
    expect(button('استخراج متن')).toBeDisabled();
  });

  it('binds the worker to the image and ignores a late result after replacement and cancellation', async () => {
    const old = start();
    expect(old.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        file: expect.objectContaining({ name: 'first.png' }),
        language: 'mixed',
        layout: 'block',
      }),
    );
    select('second.png');
    await screen.findByText('second.png');
    expect(old.terminate).toHaveBeenCalledOnce();
    const next = start();
    old.send({ type: 'result', text: 'obsolete' });
    expect(screen.queryByText('obsolete')).not.toBeInTheDocument();
    fireEvent.click(button('لغو پردازش'));
    expect(next.terminate).toHaveBeenCalledOnce();
    next.send({ type: 'result', text: 'cancelled' });
    expect(screen.queryByText('cancelled')).not.toBeInTheDocument();
    expect(button('استخراج متن')).toBeEnabled();
  });

  it('resets on input changes, preserves digits and joiners and copies the displayed raw or normalized text', async () => {
    const lang = screen.getByLabelText('زبان متن');
    const layout = screen.getByLabelText('چیدمان متن');
    expect(lang).toHaveValue('mixed');
    expect(layout).toHaveValue('block');
    fireEvent.change(lang, { target: { value: 'fas' } });
    fireEvent.change(layout, { target: { value: 'line' } });
    const job = start();
    expect(job.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ language: 'fas', layout: 'line' }),
    );
    const raw = '  \u200fمی‌روم ۱۲۳\u202c e\u0301\n';
    job.send({ type: 'result', text: raw });
    const text = document.querySelector('pre');
    expect(text?.textContent).toBe('می‌روم ۱۲۳ é');
    await act(async () => {
      fireEvent.click(button('کپی'));
    });
    expect(writeClipboardText).toHaveBeenLastCalledWith(text?.textContent);
    const rawToggle = screen.getByRole('checkbox', { name: /نمایش متن خام/ });
    expect(rawToggle).toHaveClass('size-6', 'shrink-0');
    fireEvent.click(rawToggle);
    expect(text?.textContent).toBe(raw);
    await act(async () => {
      fireEvent.click(button('کپی'));
    });
    expect(writeClipboardText).toHaveBeenLastCalledWith(raw);
    fireEvent.change(layout, { target: { value: 'block' } });
    expect(document.querySelector('pre')).toBeNull();
    expect(screen.queryByRole('button', { name: 'دانلود' })).not.toBeInTheDocument();
    const pending = start();
    fireEvent.change(lang, { target: { value: 'eng' } });
    expect(pending.terminate).toHaveBeenCalledOnce();
    expect(button('استخراج متن')).toBeEnabled();
  });

  it('treats empty or direction-only output as no match and recovers from a failed engine', () => {
    const job = start();
    job.send({ type: 'error', message: 'private image details' });
    expect(screen.getByRole('alert')).not.toHaveTextContent('private image details');
    expect(job.terminate).toHaveBeenCalledOnce();
    start().send({ type: 'result', text: ' \n\u200f\u2066\u2069' });
    expect(screen.getByRole('alert')).toHaveTextContent('متنی از تصویر استخراج نشد');
    expect(document.querySelector('pre')).toBeNull();
    start().send({ type: 'result', text: 'correct' });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('correct')).toBeVisible();
  });

  it('bounds a hung worker, cancels its timer and terminates on unmount', () => {
    vi.useFakeTimers();
    const hung = start();
    act(() => vi.advanceTimersByTime(90001));
    expect(screen.getByRole('alert')).toHaveTextContent(/زمان|طول کشید/);
    expect(hung.terminate).toHaveBeenCalledOnce();
    const current = start();
    cleanup();
    expect(current.terminate).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});
