import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ValidationToolsPage from '@/components/features/validation-tools/ValidationToolsPage';

vi.mock('@/shared/ui/toast-context', () => ({
  useToast: () => ({
    showToast: vi.fn(),
    recordCopy: vi.fn(),
  }),
}));

vi.mock('@/shared/history/recordHistory', () => ({
  recordHistory: vi.fn(),
}));

vi.mock('@/components/features/history/RecentHistoryCard', () => ({
  default: () => <div data-testid="recent-history-card" />,
}));

describe('ValidationToolsPage interactions', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn(() => true),
    });
  });

  it('toggles national id visibility mode', async () => {
    const user = userEvent.setup();
    render(<ValidationToolsPage />);

    const input = screen.getByRole('textbox', { name: 'کد ملی ۱۰ رقمی' });
    expect(input).toHaveAttribute('type', 'text');

    const card = input.closest('.card');
    if (!(card instanceof HTMLElement)) {
      throw new Error('national id card not found');
    }
    const toggle = within(card).getByRole('button', { name: 'مخفی' });
    await user.click(toggle);

    const passwordInput = screen.getByLabelText('کد ملی ۱۰ رقمی');
    expect(passwordInput).toHaveAttribute('type', 'password');
    expect(within(card).getByRole('button', { name: 'نمایش' })).toBeInTheDocument();
  });

  it('copies normalized national id value', async () => {
    const user = userEvent.setup();
    render(<ValidationToolsPage />);

    const input = screen.getByRole('textbox', { name: 'کد ملی ۱۰ رقمی' });
    await user.type(input, '0010350829');

    const card = input.closest('.card');
    if (!(card instanceof HTMLElement)) {
      throw new Error('national id card not found');
    }
    const copyButton = within(card).getByRole('button', { name: 'کپی مقدار' });
    await user.click(copyButton);

    expect(within(card).getByRole('button', { name: 'کپی شد' })).toBeInTheDocument();
  });

  it('keeps Enter navigation and blocks copying a clipped or contaminated value', async () => {
    const user = userEvent.setup();
    render(<ValidationToolsPage />);
    const labels = [
      'کد ملی ۱۰ رقمی',
      'موبایل ایران',
      'شماره کارت ۱۶ رقمی',
      'شبا (IR)',
      'کدپستی ۱۰ رقمی',
      'فرمت پلاک ایران',
    ] as const;
    await user.click(screen.getByLabelText(labels[0]));
    for (const label of labels.slice(1)) {
      await user.keyboard('{Enter}');
      expect(screen.getByLabelText(label)).toHaveFocus();
    }
    const card = screen.getByLabelText<HTMLInputElement>('شماره کارت ۱۶ رقمی');
    await user.click(card);
    await user.paste('41111111111111117');
    expect(card.value.replace(/[\s-]/g, '')).toBe('41111111111111117');
    expect(card).toHaveAttribute('aria-invalid', 'true');
    const group = card.closest('.card');
    if (!(group instanceof HTMLElement)) throw Error('Card section unavailable');
    expect(within(group).getByRole('button', { name: 'کپی مقدار' })).toBeDisabled();
    await user.clear(card);
    await user.paste('x4111111111111111');
    expect(card.value).toContain('x');
    expect(within(group).getByRole('button', { name: 'کپی مقدار' })).toBeDisabled();
  });

  it('shows invalid badge for malformed mobile number', async () => {
    const user = userEvent.setup();
    render(<ValidationToolsPage />);

    const mobileInput = screen.getByRole('textbox', { name: 'موبایل ایران' });
    await user.type(mobileInput, '0912');

    expect(await screen.findByText('نامعتبر')).toBeInTheDocument();
  });
});
