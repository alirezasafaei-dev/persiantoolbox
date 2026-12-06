import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import AIImageGenerator from '@/components/features/image-tools/AIImageGenerator';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('does not open a session on load and makes recovery an explicit request', async () => {
  const fetch = vi.fn(async () => Response.json({ ok: true, job: null }));
  vi.stubGlobal('fetch', fetch);
  render(<AIImageGenerator />);
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'بررسی درخواست قبلی' }));
  expect(await screen.findByText('درخواست قبلی پیدا نشد.')).toBeVisible();
  expect(fetch).toHaveBeenCalledOnce();
});

it('explains offline recovery without opening a session', () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
  render(<AIImageGenerator />);
  fireEvent.click(screen.getByRole('button', { name: 'بررسی درخواست قبلی' }));
  expect(screen.getByRole('status')).toHaveTextContent('به اینترنت نیاز دارد');
  expect(fetch).not.toHaveBeenCalled();
});
