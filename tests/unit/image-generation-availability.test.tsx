import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AIImageGenerator from '@/components/features/image-tools/AIImageGenerator';

const api = vi.fn<typeof fetch>();
const ok = () => Response.json({ job: null, available: true });
const field = () => screen.getByRole('textbox', { name: 'توضیح تصویر' });
const agree = () => screen.getByRole('checkbox');
const submit = () => screen.getByRole('button', { name: 'ساخت تصویر' });
const retry = () => screen.findByRole('button', { name: 'بررسی دوبارهٔ وضعیت' });
const endpoint = '/api/image-generation';
function closed() {
  expect(field()).toBeDisabled();
  expect(agree()).toBeDisabled();
  expect(submit()).toBeDisabled();
}
beforeEach(() => {
  api.mockReset();
  vi.stubGlobal('fetch', api);
});
afterEach(() => vi.unstubAllGlobals());

describe('image creation availability', () => {
  it.each([
    [503, { code: 'unavailable' }, /در دسترس نیست/],
    [429, { code: 'quota_reached' }, /سقف استفاده/],
    [429, { code: 'queue_full' }, /صف تصویرساز پر/],
    [200, { job: null, available: true, code: 'unavailable' }, /در دسترس نیست/],
    [200, { job: null }, /در دسترس نیست/],
    [200, { available: true }, /در دسترس نیست/],
    [200, { job: null, available: 'true' }, /در دسترس نیست/],
    [200, { job: { status: 'running' }, available: true }, /در دسترس نیست/],
    [200, { job: null, available: false, code: 'disabled' }, /فعال نشده/],
  ] as const)(
    'closes on HTTP %s and %j until a read-only retry succeeds',
    async (status, data, reason) => {
      const user = userEvent.setup();
      api.mockResolvedValueOnce(Response.json(data, { status })).mockResolvedValueOnce(ok());
      render(<AIImageGenerator />);
      closed();
      expect(await screen.findByText(reason)).toBeVisible();
      closed();
      await user.click(await retry());
      await waitFor(() => expect(field()).toBeEnabled());
      expect(submit()).toBeDisabled();
      expect(agree()).not.toBeChecked();
      expect(api).toHaveBeenCalledTimes(2);
      for (const [url, options] of api.mock.calls) {
        expect(url).toBe(endpoint);
        expect(options?.cache).toBe('no-store');
        expect(options?.body).toBeUndefined();
        expect(options?.method ?? 'GET').toBe('GET');
      }
    },
  );

  it('only accepts the current status request after a remount', async () => {
    let resolve!: (r: Response) => void;
    api
      .mockReturnValueOnce(
        new Promise<Response>((r) => {
          resolve = r;
        }),
      )
      .mockResolvedValueOnce(Response.json({ code: 'disabled' }, { status: 503 }));
    const first = render(<AIImageGenerator />);
    closed();
    first.unmount();
    render(<AIImageGenerator />);
    expect(await screen.findByText(/فعال نشده/)).toBeVisible();
    await act(async () => resolve(ok()));
    closed();
    expect(api).toHaveBeenCalledTimes(2);
  });

  it('does not resubmit on failed confirmation, double submit, or a status retry', async () => {
    const user = userEvent.setup();
    let fail!: (reason: Error) => void;
    api
      .mockResolvedValueOnce(ok())
      .mockReturnValueOnce(
        new Promise<Response>((_, reject) => {
          fail = reject;
        }),
      )
      .mockResolvedValueOnce(ok());
    render(<AIImageGenerator />);
    await waitFor(() => expect(field()).toBeEnabled());
    await user.type(field(), 'synthetic paint');
    expect(submit()).toBeDisabled();
    await user.click(agree());
    const form = submit().closest('form');
    if (!form) throw new Error('Missing consent form');
    await act(async () => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    expect(api).toHaveBeenCalledTimes(2);
    expect(api.mock.calls[1]?.[1]?.method).toBe('POST');
    closed();
    await act(async () => fail(new Error('synthetic private detail')));
    expect(await screen.findByText(/تأیید نشد/)).toBeVisible();
    expect(document.body).not.toHaveTextContent('synthetic private detail');
    closed();
    await user.click(await retry());
    await waitFor(() => expect(field()).toBeEnabled());
    expect(agree()).not.toBeChecked();
    expect(submit()).toBeDisabled();
    expect(api).toHaveBeenCalledTimes(3);
    expect(api.mock.calls[2]?.[1]?.body).toBeUndefined();
  });

  it('blocks new submissions if the server refuses admission after the prompt was written', async () => {
    api
      .mockResolvedValueOnce(ok())
      .mockResolvedValueOnce(Response.json({ code: 'quota_reached' }, { status: 429 }));
    const user = userEvent.setup();
    render(<AIImageGenerator />);
    await waitFor(() => expect(field()).toBeEnabled());
    await user.type(field(), 'synthetic scene');
    await user.click(agree());
    await user.click(submit());
    expect(await screen.findByText(/سقف استفاده/)).toBeVisible();
    closed();
    expect(await retry()).toBeEnabled();
    expect(api).toHaveBeenCalledTimes(2);
  });

  it('refuses a synthetic submit event before readiness, consent or a complete prompt', async () => {
    const user = userEvent.setup();
    let release!: (r: Response) => void;
    api.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        release = resolve;
      }),
    );
    render(<AIImageGenerator />);
    const form = submit().closest('form');
    if (!form) throw new Error('Missing consent form');
    fireEvent.submit(form);
    expect(api).toHaveBeenCalledTimes(1);
    await act(async () => release(ok()));
    await waitFor(() => expect(field()).toBeEnabled());
    await user.type(field(), 'synthetic paint');
    fireEvent.submit(form);
    expect(api).toHaveBeenCalledTimes(1);
    await user.clear(field());
    await user.type(field(), '      a  ');
    await user.click(agree());
    expect(submit()).toBeDisabled();
    fireEvent.submit(form);
    expect(api).toHaveBeenCalledTimes(1);
  });

  it('does not announce success or offer a file if the current download is missing', async () => {
    const job = {
      id: crypto.randomUUID(),
      status: 'ready',
      stage: 'ready',
      code: null,
      createdAt: Date.now(),
      expiresAt: Date.now() + 10000,
    };
    api
      .mockResolvedValueOnce(Response.json({ job, available: false, code: 'unavailable' }))
      .mockResolvedValueOnce(Response.json({ code: 'not_found' }, { status: 404 }));
    render(<AIImageGenerator />);
    expect(await screen.findByText(/زمان نگهداری|دریافت تصویر ممکن نشد/)).toBeVisible();
    expect(screen.queryByText('تصویر آماده است.')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'دانلود تصویر' })).not.toBeInTheDocument();
    expect(await retry()).toBeEnabled();
    closed();
    expect(api).toHaveBeenCalledTimes(2);
    expect(api.mock.calls[1]?.[0]).toBe(`${endpoint}?id=${job.id}&image=1`);
  });

  it.each([
    ['empty', new Uint8Array(0), 'image/jpeg'],
    [
      'mismatched content',
      Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82),
      'image/jpeg',
    ],
    ['html', new Uint8Array(50), 'text/html'],
  ] as const)(
    'rejects a response with %s and never offers an unrelated image',
    async (_name, bytes, type) => {
      const job = {
        id: crypto.randomUUID(),
        status: 'ready',
        stage: 'ready',
        code: null,
        createdAt: Date.now(),
        expiresAt: Date.now() + 10000,
      };
      api
        .mockResolvedValueOnce(Response.json({ job, available: true }))
        .mockResolvedValueOnce(new Response(bytes, { headers: { 'content-type': type } }));
      render(<AIImageGenerator />);
      expect(await screen.findByText(/دریافت تصویر ممکن نشد|خروجی قابل دریافت/)).toBeVisible();
      expect(screen.queryByText('تصویر آماده است.')).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'دانلود تصویر' })).not.toBeInTheDocument();
      expect(await retry()).toBeEnabled();
      closed();
      expect(api).toHaveBeenCalledTimes(2);
    },
  );

  it('never follows a status response for a different job', async () => {
    vi.useFakeTimers();
    try {
      const job = {
        id: crypto.randomUUID(),
        status: 'running',
        stage: 'processing',
        code: null,
        createdAt: Date.now(),
        expiresAt: Date.now() + 300000,
      };
      api
        .mockResolvedValue(Response.json({ code: 'not_found' }, { status: 404 }))
        .mockResolvedValueOnce(Response.json({ job, available: false, code: 'already_running' }))
        .mockResolvedValueOnce(
          Response.json({ job: { ...job, id: crypto.randomUUID(), status: 'ready' } }),
        );
      await act(async () => {
        render(<AIImageGenerator />);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3100);
      });
      expect(api).toHaveBeenCalledTimes(2);
      expect(screen.getByRole('button', { name: 'بررسی دوبارهٔ وضعیت' })).toBeEnabled();
      expect(screen.queryByRole('link', { name: 'دانلود تصویر' })).not.toBeInTheDocument();
      closed();
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not replace a confirmed cancellation with an earlier status response', async () => {
    vi.useFakeTimers();
    try {
      const job = {
        id: crypto.randomUUID(),
        status: 'running',
        stage: 'processing',
        code: null,
        createdAt: Date.now(),
        expiresAt: Date.now() + 300000,
      };
      let finish!: (r: Response) => void;
      api
        .mockResolvedValueOnce(Response.json({ job, available: false, code: 'already_running' }))
        .mockReturnValueOnce(
          new Promise<Response>((resolve) => {
            finish = resolve;
          }),
        )
        .mockResolvedValueOnce(
          Response.json({ job: { ...job, status: 'cancelled', stage: 'cancelled' } }),
        );
      await act(async () => {
        render(<AIImageGenerator />);
      });
      closed();
      const cancel = screen.getByRole('button', { name: 'لغو انتظار' });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3100);
      });
      expect(api).toHaveBeenCalledTimes(2);
      expect(api.mock.calls[1]?.[0]).toBe(`${endpoint}?id=${job.id}`);
      await act(async () => {
        fireEvent.click(cancel);
      });
      expect(api).toHaveBeenCalledTimes(3);
      expect(api.mock.calls[2]?.[1]?.method).toBe('POST');
      expect(screen.getByText(/انتظار شما لغو شد/)).toBeVisible();
      await act(async () =>
        finish(Response.json({ job: { ...job, status: 'ready', stage: 'ready' } })),
      );
      await act(async () => {
        await vi.advanceTimersByTimeAsync(6100);
      });
      expect(screen.getByText(/انتظار شما لغو شد/)).toBeVisible();
      expect(screen.queryByRole('link', { name: 'دانلود تصویر' })).not.toBeInTheDocument();
      expect(api).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });
});
