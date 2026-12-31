import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CaseConverter from '@/components/features/text-tools/CaseConverter';
import RemoveSpaces from '@/components/features/text-tools/RemoveSpaces';
import PasswordGenerator from '@/components/features/validation-tools/PersianPasswordGenerator';
import { ToastContext } from '@/shared/ui/toast-context';
import { writeClipboardText } from '@/shared/utils/clipboard';

vi.mock('@/shared/utils/clipboard', () => ({ writeClipboardText: vi.fn() }));

const showToast = vi.fn();
const copy = vi.mocked(writeClipboardText);
function mount(child: ReactNode) {
  return render(<ToastContext.Provider value={{ showToast }}>{child}</ToastContext.Provider>);
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const enter = (value: string) =>
  fireEvent.change(screen.getByLabelText('متن ورودی'), { target: { value } });
const output = () => screen.getByLabelText('متن خروجی');

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe('whitespace cleanup', () => {
  it('preserves empty lines, indentation boundaries, the final newline and joiners by default', () => {
    mount(<RemoveSpaces />);
    enter('  می‌روم\u00a0 خانه \t\n \t\n\t Next   line  \n');
    expect(output()).toHaveValue('می‌روم خانه\n\nNext line\n');
    fireEvent.click(button(/تک‌خطی/));
    expect(output()).toHaveValue('می‌روم خانه Next line');
    fireEvent.click(button('همه فاصله‌ها'));
    expect(output()).toHaveValue('می‌رومخانهNextline');
    fireEvent.click(button('فاصله ابتدای خط'));
    expect(output()).toHaveValue('می‌روم\u00a0 خانه \t\n\nNext   line  \n');
    fireEvent.click(button('فاصله انتهای خط'));
    expect(output()).toHaveValue('  می‌روم\u00a0 خانه\n\n\t Next   line\n');
  });

  it('does not offer an empty result to overwrite the clipboard', () => {
    mount(<RemoveSpaces />);
    enter('  \t');
    expect(output()).toHaveValue('');
    expect(screen.queryByRole('button', { name: 'کپی' })).not.toBeInTheDocument();
  });
});

describe('title and sentence case', () => {
  it('normalizes mixed words and keeps known uppercase abbreviations, Persian and contractions', () => {
    mount(<CaseConverter />);
    enter("hELLO WoRLD! dON'T FORGET API. متن می‌روم xYz؟ «hI»\nPDF FORM");
    fireEvent.click(button(/Title/));
    expect(output()).toHaveValue("Hello World! Don't Forget API. متن می‌روم Xyz؟ «Hi»\nPDF Form");
    fireEvent.click(button(/Sentence/));
    expect(output()).toHaveValue("Hello world! Don't forget API. متن می‌روم xyz؟ «Hi»\nPDF form");
    enter('sEE 3.14 aND ۱.۵ bEFORE… “éCOLE”\nfRESH lINE');
    expect(output()).toHaveValue('See 3.14 and ۱.۵ before… “École”\nFresh line');
  });

  it('keeps the explicit upper, lower and toggle modes independent of acronym rules', () => {
    mount(<CaseConverter />);
    enter('TiTle API فارسی');
    expect(output()).toHaveValue('TITLE API فارسی');
    fireEvent.click(button(/lower/));
    expect(output()).toHaveValue('title api فارسی');
    fireEvent.click(button(/tOGGLE/));
    expect(output()).toHaveValue('tItLE api فارسی');
  });
});

describe('current result and clipboard', () => {
  it('confirms only a completed write and reports a rejected write without false success', async () => {
    mount(<RemoveSpaces />);
    enter('  یک  \n دو  ');
    let finish!: () => void;
    copy.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    const action = button('کپی');
    fireEvent.click(action);
    expect(copy).toHaveBeenCalledWith('یک\nدو');
    expect(action).toBeDisabled();
    expect(showToast).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(showToast).toHaveBeenCalledWith('کپی شد', 'success');
    showToast.mockClear();
    copy.mockRejectedValueOnce(new Error('denied'));
    fireEvent.click(action);
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('کپی انجام نشد', 'error'));
    expect(showToast).toHaveBeenCalledTimes(1);
  });

  it('does not confirm an older write even after editing back to the same result', async () => {
    mount(<CaseConverter />);
    enter('first');
    let finish!: () => void;
    copy.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    fireEvent.click(button('کپی نتیجه'));
    expect(copy).toHaveBeenCalledWith('FIRST');
    enter('second');
    enter('first');
    await act(async () => finish());
    expect(showToast).not.toHaveBeenCalled();
    expect(button('کپی نتیجه')).toBeEnabled();
  });
});

describe('password settings', () => {
  const make = () => fireEvent.click(button('تولید رمز عبور'));
  const setSize = (value: number) =>
    fireEvent.change(screen.getByRole('slider'), { target: { value: String(value) } });
  const read = () => document.querySelector('.select-all')?.textContent;
  const random = () => vi.mocked(window.crypto.getRandomValues);

  beforeEach(() => {
    // Public test offsets only. Do not emit generated credentials in failure snapshots.
    vi.spyOn(window.crypto, 'getRandomValues').mockImplementation((view) => {
      if (view instanceof Uint8Array || view instanceof Uint32Array) {
        const offsets = [0, 26, 52, 62, 88];
        for (let i = 0; i < view.length; i++) view[i] = offsets[i % offsets.length] ?? 0;
      }
      return view;
    });
  });

  it('expires the old result and copy action on any settings edit including an undo', () => {
    mount(<PasswordGenerator />);
    make();
    expect(read()?.length).toBe(16);
    setSize(8);
    expect(read() === undefined).toBe(true);
    setSize(16);
    expect(screen.queryByRole('button', { name: 'کپی' })).not.toBeInTheDocument();
    make();
    fireEvent.click(button('اعداد'));
    expect(read() === undefined).toBe(true);
    expect(button('اعداد')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(button('حروف بزرگ'));
    fireEvent.click(button('حروف کوچک'));
    expect(button('تولید رمز عبور')).toBeDisabled();
    fireEvent.click(button('فارسی'));
    setSize(64);
    make();
    expect(/^\p{Script=Arabic}{64}$/u.test(read() ?? '')).toBe(true);
  });

  it('includes each selected group at minimum length, rejecting incomplete samples', async () => {
    mount(<PasswordGenerator />);
    setSize(8);
    fireEvent.click(button('نمادها'));
    fireEvent.click(button('فارسی'));
    const bytes = random().mockImplementationOnce((buffer) => {
      if (buffer) new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength).fill(0);
      return buffer;
    });
    make();
    expect(bytes.mock.calls.length > 1).toBe(true);
    const result = read() ?? '';
    expect(result.length).toBe(8);
    expect(
      [/[A-Z]/, /[a-z]/, /\d/, /[^\p{L}\d]/u, /\p{Script=Arabic}/u].every((re) => re.test(result)),
    ).toBe(true);
    fireEvent.click(button('کپی'));
    await waitFor(() => expect(copy.mock.calls[0]?.[0] === result).toBe(true));
  });

  it('bounds retries on unusable random samples and rejects out-of-range bytes', () => {
    mount(<PasswordGenerator />);
    fireEvent.click(button('حروف بزرگ'));
    fireEvent.click(button('حروف کوچک'));
    random().mockImplementation((view) => {
      if (view) new Uint8Array(view.buffer, view.byteOffset, view.byteLength).fill(255);
      return view;
    });
    make();
    expect(read() === undefined).toBe(true);
    expect(screen.getByRole('alert')).toBeVisible();
  });

  it('clears a previous result on entropy failure without falling back or exposing error details', () => {
    mount(<PasswordGenerator />);
    make();
    expect(read()?.length).toBe(16);
    random().mockImplementationOnce(() => {
      throw new Error('private runtime detail');
    });
    make();
    expect(read() === undefined).toBe(true);
    expect(screen.getByRole('alert')).not.toHaveTextContent('private runtime detail');
    make();
    expect(read()?.length).toBe(16);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
