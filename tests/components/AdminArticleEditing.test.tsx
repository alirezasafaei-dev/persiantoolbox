import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ContentPage from '@/app/admin/content/page';

const toast = vi.hoisted(() => vi.fn());
vi.mock('@/shared/ui/toast-context', () => ({ useToast: () => ({ showToast: toast }) }));
const article = {
  slug: 'test-article',
  title: 'مقالهٔ آزمایشی',
  date: '2026-01-01',
  category: 'آموزشی',
  tags: ['نمونه'],
  description: 'توضیح',
  author: 'تیم',
  coverImage: '',
  published: true,
};
const original = 'متن اصلی مقاله';
const request = vi.fn();
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const list = () => reply({ ok: true, posts: [article], categories: ['آموزشی'], tags: ['نمونه'] });
const detail = () => reply({ ok: true, post: { ...article, content: original } });
const bodyLabel = 'محتوای مقاله به زبان مارک‌داون';

beforeEach(() => {
  request.mockReset().mockResolvedValueOnce(list());
  vi.stubGlobal('fetch', request);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('article editor', () => {
  it('loads the authenticated body before editing and keeps the form open if saving fails', async () => {
    request.mockResolvedValueOnce(detail()).mockResolvedValueOnce(reply({ ok: false }, 409));
    render(<ContentPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'ویرایش' }));
    const body = await screen.findByLabelText(bodyLabel);
    expect(body).toHaveValue(original);
    expect(screen.getByLabelText('نامک مقاله')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('عنوان مقاله'), { target: { value: 'عنوان تازه' } });
    fireEvent.click(screen.getByRole('button', { name: 'بروزرسانی' }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.any(String), 'error'));
    expect(body).toHaveValue(original);
    const payload = request.mock.calls[2]?.[1];
    expect(payload.method).toBe('PUT');
    expect(JSON.parse(payload.body)).toMatchObject({
      content: original,
      title: 'عنوان تازه',
      slug: article.slug,
    });
    expect(toast).not.toHaveBeenCalledWith(expect.any(String), 'success');
  });

  it('refuses to open an empty substitute after a failed detail request', async () => {
    request.mockResolvedValueOnce(reply({ ok: false }, 404));
    render(<ContentPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'ویرایش' }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.any(String), 'error'));
    expect(screen.queryByLabelText(bodyLabel)).toBeNull();
  });

  it('does not automatically rewrite or publish an existing live post', async () => {
    request.mockResolvedValueOnce(detail());
    render(<ContentPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'ویرایش' }));
    const body = await screen.findByLabelText(bodyLabel);
    expect(body).toHaveValue(original);
    vi.useFakeTimers();
    fireEvent.change(body, { target: { value: 'کار ناتمام' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(61000);
    });
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('saves a new draft once, then only updates the same draft on subsequent changes', async () => {
    request
      .mockResolvedValueOnce(reply({ ok: true, slug: 'draft' }))
      .mockResolvedValueOnce(list())
      .mockResolvedValueOnce(reply({ ok: true, slug: 'draft' }))
      .mockResolvedValueOnce(list());
    render(<ContentPage />);
    const add = await screen.findByRole('button', { name: 'مقاله جدید' });
    vi.useFakeTimers();
    fireEvent.click(add);
    fireEvent.change(screen.getByLabelText('عنوان مقاله'), { target: { value: 'آزمایشی' } });
    fireEvent.change(screen.getByLabelText('نامک مقاله'), { target: { value: 'draft' } });
    fireEvent.change(screen.getByLabelText(bodyLabel), { target: { value: 'متن اولیه' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(31000);
    });
    expect(request.mock.calls[1]?.[1]?.method).toBe('POST');
    expect(screen.getByLabelText('نامک مقاله')).toBeDisabled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(31000);
    });
    expect(request).toHaveBeenCalledTimes(3);
    fireEvent.change(screen.getByLabelText(bodyLabel), { target: { value: 'متن دوم' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(31000);
    });
    expect(request.mock.calls[3]?.[1]?.method).toBe('PUT');
    expect(JSON.parse(request.mock.calls[3]?.[1]?.body).published).toBe(false);
  });
});
