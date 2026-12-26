import { StrictMode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PasswordRecoveryForm from '@/components/features/monetization/PasswordRecoveryForm';

const first = '1'.repeat(64);
const second = '2'.repeat(64);
const success = () => Response.json({ ok: true, message: 'درخواست انجام شد.' });

function openLink(hash: string) {
  act(() => {
    history.pushState(null, '', location.pathname + hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

function fillAndSubmit(verify: boolean) {
  const field = screen.getByLabelText(verify ? 'رمز عبور حساب' : 'رمز عبور جدید');
  const change = { target: { value: 'Test' + '99' + 'Only' } };
  fireEvent.change(field, change);
  if (!verify) fireEvent.change(screen.getByLabelText('تکرار رمز عبور'), change);
  fireEvent.click(screen.getByRole('button', { name: verify ? 'تأیید ایمیل' : 'تعیین رمز عبور' }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
});

describe.each([true, false])('opening another account link in place (verify=%s)', (verify) => {
  const route = verify ? '/verify-email' : '/reset-password';

  it('clears stale success, strips the new fragment and submits only the latest challenge', async () => {
    const request = vi.fn().mockImplementation(async () => success());
    vi.stubGlobal('fetch', request);
    history.replaceState(null, '', `${route}#token=${first}`);
    render(
      <StrictMode>
        <PasswordRecoveryForm verify={verify} reset={!verify} />
      </StrictMode>,
    );
    expect(location.hash).toBe('');
    fillAndSubmit(verify);
    await screen.findByRole('status');
    openLink(`#token=${second}`);
    expect(location.hash).toBe('');
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByLabelText(verify ? 'رمز عبور حساب' : 'رمز عبور جدید')).toHaveValue('');
    fillAndSubmit(verify);
    await screen.findByRole('status');
    expect(request.mock.calls.map((call) => JSON.parse(call[1].body).token)).toEqual([
      first,
      second,
    ]);
    openLink('#token=invalid');
    expect(location.hash).toBe('');
    expect(screen.getByRole('alert')).toHaveTextContent(
      verify ? 'لینک تأیید ایمیل' : 'لینک بازیابی',
    );
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('ignores a delayed response for a superseded link and clears secrets', async () => {
    let finish!: (value: Response) => void;
    vi.stubGlobal(
      'fetch',
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    );
    history.replaceState(null, '', `${route}#token=${first}`);
    render(<PasswordRecoveryForm verify={verify} reset={!verify} />);
    fillAndSubmit(verify);
    openLink(`#token=${second}`);
    await act(async () => finish(success()));
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByLabelText(verify ? 'رمز عبور حساب' : 'رمز عبور جدید')).toHaveValue('');
    expect(screen.getByRole('button')).toBeEnabled();
    expect(location.hash).toBe('');
  });
});
