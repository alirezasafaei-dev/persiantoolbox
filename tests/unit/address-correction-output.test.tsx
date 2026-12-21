import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import AddressFaToEnTool from '@/components/features/text-tools/AddressFaToEnTool';
import { trackAnalyticsEvent } from '@/shared/analytics/events';
import { writeAnalyticsConsent } from '@/shared/consent/analyticsConsent';

vi.mock('@/shared/ui/toast-context', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

vi.mock(import('@/shared/analytics/events'), async (original) => ({
  ...(await original()),
  trackAnalyticsEvent: vi.fn(),
}));

async function enterAddress(user: ReturnType<typeof userEvent.setup>) {
  for (const [label, value] of [
    ['استان', 'تهران'],
    ['شهر', 'تهران'],
    ['خیابان', 'خیابان فرشته'],
    ['پلاک', '۱۲'],
  ] as const)
    await user.type(screen.getByLabelText(label), value);
}

function getCorrectionCard(label: HTMLElement): HTMLElement {
  const card = label.parentElement?.parentElement;
  if (!card) throw new Error('Missing address correction card');
  return card;
}

async function correctLine(user: ReturnType<typeof userEvent.setup>) {
  const card = getCorrectionCard(screen.getByText('خط اول آدرس', { exact: true }));
  await user.click(within(card).getByRole('button', { name: 'اصلاح املا' }));
  const input = screen.getByLabelText('اصلاح املای خط اول آدرس');
  await user.clear(input);
  await user.type(input, 'Fereshteh St, No. 12{Enter}');
}

describe('manual address corrections', () => {
  it.each(['پستی دقیق', 'خوانا'])(
    'uses the corrected line in every output and clipboard in %s mode',
    async (mode) => {
      const user = userEvent.setup();
      render(<AddressFaToEnTool compact />);
      await enterAddress(user);
      await user.click(screen.getByRole('button', { name: mode }));
      await correctLine(user);
      expect(screen.getByLabelText<HTMLTextAreaElement>('خروجی تک‌خطی').value).toContain(
        'Fereshteh St, No. 12',
      );
      await user.click(screen.getByRole('button', { name: 'کپی تک‌خطی' }));
      expect(await navigator.clipboard.readText()).toContain('Fereshteh St, No. 12');
      await user.click(screen.getByRole('button', { name: 'کپی چندخطی' }));
      expect(await navigator.clipboard.readText()).toContain('Fereshteh St, No. 12');
      await user.click(screen.getByRole('button', { name: 'کپی کل خروجی' }));
      expect(await navigator.clipboard.readText()).toContain('Address: Fereshteh St, No. 12');
      await user.click(screen.getByRole('button', { name: 'خروجی خوانا' }));
      await user.click(screen.getByRole('button', { name: 'کپی کل خروجی' }));
      expect(await navigator.clipboard.readText()).toContain('Fereshteh St, No. 12');
    },
  );

  it('keeps corrections across output modes and discards them when the source address changes', async () => {
    const user = userEvent.setup();
    render(<AddressFaToEnTool compact />);
    await enterAddress(user);
    await correctLine(user);
    await user.click(screen.getByRole('button', { name: 'خوانا' }));
    expect(screen.getByLabelText<HTMLTextAreaElement>('خروجی تک‌خطی').value).toContain(
      'Fereshteh St',
    );
    await user.clear(screen.getByLabelText('خیابان'));
    await user.type(screen.getByLabelText('خیابان'), 'خیابان ولیعصر');
    expect(screen.getByLabelText<HTMLTextAreaElement>('خروجی تک‌خطی').value).toContain('Valiasr');
    expect(screen.getByLabelText<HTMLTextAreaElement>('خروجی تک‌خطی').value).not.toContain(
      'Fereshteh',
    );
  });

  it('discards an unfinished correction when the source address changes', async () => {
    const user = userEvent.setup();
    render(<AddressFaToEnTool compact />);
    await enterAddress(user);
    const card = getCorrectionCard(screen.getByText('خط اول آدرس', { exact: true }));
    await user.click(within(card).getByRole('button', { name: 'اصلاح املا' }));
    await user.clear(screen.getByLabelText('اصلاح املای خط اول آدرس'));
    await user.type(screen.getByLabelText('اصلاح املای خط اول آدرس'), 'OLD ADDRESS');
    await user.type(screen.getByLabelText('پلاک'), '۳');
    expect(screen.queryByLabelText('اصلاح املای خط اول آدرس')).not.toBeInTheDocument();
    expect(screen.getByLabelText<HTMLTextAreaElement>('خروجی تک‌خطی').value).not.toContain(
      'OLD ADDRESS',
    );
  });

  it.each(['پستی دقیق', 'خوانا'])(
    'uses a corrected city in maps, report and templates in %s mode',
    async (mode) => {
      const user = userEvent.setup();
      render(<AddressFaToEnTool compact />);
      await enterAddress(user);
      await user.clear(screen.getByLabelText('شهر'));
      await user.type(screen.getByLabelText('شهر'), 'شهر آزمایشی');
      await user.click(screen.getByRole('button', { name: mode }));
      const card = getCorrectionCard(screen.getByText('شهر', { selector: 'span', exact: true }));
      await user.click(within(card).getByRole('button', { name: 'اصلاح املا' }));
      await user.clear(screen.getByLabelText('اصلاح املای شهر'));
      await user.type(screen.getByLabelText('اصلاح املای شهر'), 'Test City{Enter}');
      expect(screen.getByLabelText<HTMLTextAreaElement>('خروجی تک‌خطی').value).toContain(
        'Test City',
      );
      for (const name of ['باز کردن در نشان', 'باز کردن در بلد']) {
        expect(
          decodeURIComponent(screen.getByRole('link', { name }).getAttribute('href') ?? ''),
        ).toContain('Test City');
      }
      await user.click(screen.getByRole('button', { name: 'کپی چندخطی' }));
      expect(await navigator.clipboard.readText()).toContain('Test City');
      await user.click(screen.getByRole('button', { name: 'کپی کل خروجی' }));
      expect(await navigator.clipboard.readText()).toContain('City: Test City');
      await user.click(screen.getByRole('button', { name: 'کپی گزارش خطا' }));
      const report = JSON.parse(await navigator.clipboard.readText());
      expect(report.generated.city).toBe('Test City');
      expect(report.generated.singleLine).toContain('Test City');
      expect(report.input.city).toBe('شهر آزمایشی');
    },
  );

  it('counts only the first successful direct output copy with analytics consent', async () => {
    localStorage.removeItem('pt-consent');
    const events = vi.mocked(trackAnalyticsEvent);
    events.mockClear();
    const user = userEvent.setup();
    const { unmount } = render(<AddressFaToEnTool compact />);
    try {
      await enterAddress(user);
      const single = screen.getByRole('button', { name: 'کپی تک‌خطی' });
      const multi = screen.getByRole('button', { name: 'کپی چندخطی' });
      const copyEvents = () => events.mock.calls.filter(([name]) => name === 'tool_output_copy');
      await user.click(single);
      expect(copyEvents()).toHaveLength(0);

      localStorage.setItem(
        'pt-consent',
        JSON.stringify({ version: 'v2', analytics_storage: true }),
      );
      const write = vi.spyOn(navigator.clipboard, 'writeText');
      write.mockRejectedValueOnce(new Error('clipboard unavailable'));
      await user.click(single);
      expect(copyEvents()).toHaveLength(0);

      await user.click(screen.getByRole('button', { name: 'کپی گزارش خطا' }));
      expect(copyEvents()).toHaveLength(0);
      await user.click(multi);
      await user.click(single);
      expect(copyEvents()).toEqual([['tool_output_copy', { tool_id: 'address-fa-to-en' }]]);
    } finally {
      vi.restoreAllMocks();
      localStorage.removeItem('pt-consent');
      unmount();
    }
  });

  it('discards a copy in flight across revocation and lets a fresh copy count', async () => {
    const user = userEvent.setup();
    const events = vi.mocked(trackAnalyticsEvent);
    const granted = {
      version: 'v2',
      analytics_storage: true,
      ad_storage: false,
      ad_user_data: false,
      ad_personalization: false,
    } as const;
    writeAnalyticsConsent(granted);
    const { unmount } = render(<AddressFaToEnTool compact />);
    try {
      await enterAddress(user);
      const button = screen.getByRole('button', { name: 'کپی تک‌خطی' });
      events.mockClear();
      const write = vi.spyOn(navigator.clipboard, 'writeText');
      write.mockImplementationOnce(async () => {
        writeAnalyticsConsent({ ...granted, analytics_storage: false });
        writeAnalyticsConsent(granted);
      });
      await user.click(button);
      expect(write).toHaveBeenCalledTimes(1);
      expect(screen.getByText('تماس درباره تبدیل گروهی')).toBeVisible();
      expect(events).not.toHaveBeenCalled();
      await user.click(button);
      expect(events.mock.calls).toEqual([['tool_output_copy', { tool_id: 'address-fa-to-en' }]]);
    } finally {
      vi.restoreAllMocks();
      localStorage.removeItem('pt-consent');
      unmount();
    }
  });

  it('offers bulk conversion contact after a direct copy and keeps the address out of contact links', async () => {
    const user = userEvent.setup();
    render(<AddressFaToEnTool compact />);
    await enterAddress(user);
    const contactName = 'تماس درباره تبدیل گروهی';
    expect(screen.queryByRole('link', { name: contactName })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'کپی گزارش خطا' }));
    expect(screen.queryByRole('link', { name: contactName })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'کپی تک‌خطی' }));
    expect(screen.getByRole('link', { name: contactName })).toHaveAttribute('href', '/contact');
    const email = new URL(
      screen.getByRole('link', { name: 'پرس‌وجو با ایمیل' }).getAttribute('href') ?? '',
    );
    expect(email.protocol).toBe('mailto:');
    expect([...email.searchParams.entries()]).toEqual([
      ['subject', 'پرس‌وجو درباره تبدیل گروهی آدرس'],
    ]);
  });
});
