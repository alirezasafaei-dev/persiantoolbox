import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EmploymentContractForm from '@/components/features/business-employment/EmploymentContractForm';
import SaleAgreementForm from '@/components/features/contract-sale/SaleAgreementForm';
import SalonContractForm from '@/components/features/contract-salon/SalonContractForm';
import LeaseAgreementForm from '@/components/features/contract-lease/LeaseAgreementForm';
import VehicleSaleForm from '@/components/features/contract-vehicle/VehicleSaleForm';
import FormalLetterForm from '@/components/features/formal-letter/FormalLetterForm';
import WorkCertificateForm from '@/components/features/work-certificate/WorkCertificateForm';

vi.mock('@/shared/hooks/useSubscriptionStatus', () => ({
  useSubscriptionStatus: () => ({ isPremium: false }),
}));

const forms = [
  ['business-employment', EmploymentContractForm, 'نام کارفرما *'],
  ['work-certificate', WorkCertificateForm, 'نام و نام خانوادگی *'],
  ['formal-letter', FormalLetterForm, 'نام *'],
] as const;
const button = (name: string) => screen.getByRole('button', { name });
const edit = (name: string, value: string) => {
  const [field] = screen.getAllByLabelText(name);
  if (!field) {
    throw new Error('Missing form field');
  }
  fireEvent.change(field, { target: { value } });
};
const flush = () =>
  act(() => {
    vi.advanceTimersByTime(1500);
  });
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.setSystemTime(new Date('2026-03-20T20:30:01Z'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('new drafts stay in the tab unless explicitly saved to this device', () => {
  it.each(forms)(
    '%s keeps fresh edits private and preserves its device identifier on reload',
    (type, Form, name) => {
      const key = `persian-tools.${type}.v1`;
      const first = render(<Form />);
      edit(name, 'SAMPLE-ONE');
      flush();
      expect(localStorage.getItem(key)).toBeNull();
      expect(Object.values(sessionStorage).join()).toContain('SAMPLE-ONE');
      edit(name, 'SAMPLE-TWO');
      fireEvent(window, new Event('pagehide'));
      first.unmount();
      const reloaded = render(<Form />);
      expect(screen.getAllByLabelText(name)[0]).toHaveValue('SAMPLE-TWO');
      fireEvent.click(button('ذخیره روی این دستگاه'));
      const [persisted] = JSON.parse(localStorage.getItem(key) ?? '[]');
      expect(persisted.id).toBeTruthy();
      expect(Object.values(sessionStorage).join()).not.toContain('SAMPLE-TWO');
      reloaded.unmount();
      render(<Form />);
      edit(name, 'SAMPLE-THREE');
      flush();
      const saved = JSON.parse(localStorage.getItem(key) ?? '[]');
      expect(saved).toHaveLength(1);
      expect(saved[0]).toMatchObject({ id: persisted.id, createdAt: persisted.createdAt });
      expect(Object.values(saved[0].data)).toContain('SAMPLE-THREE');
      fireEvent.click(button('حذف پیش‌نویس'));
      fireEvent.click(button('تأیید حذف'));
      flush();
      expect(localStorage.getItem(key)).toBeNull();
      expect(screen.getAllByLabelText(name)[0]).toHaveValue('');
      fireEvent.click(button('خاموش کردن ذخیره موقت'));
      edit(name, 'NOT-STORED');
      flush();
      expect(Object.values(sessionStorage).join()).not.toContain('NOT-STORED');
      expect(localStorage.getItem(key)).toBeNull();
    },
  );

  it.each(forms)('%s leaves unreadable device data intact', (type, Form, name) => {
    const key = `persian-tools.${type}.v1`;
    const bad = JSON.stringify([
      { id: 'stored', data: null, createdAt: '2026-01-01', updatedAt: '2026-01-01' },
    ]);
    localStorage.setItem(key, bad);
    render(<Form />);
    expect(screen.getByText(/قابل خواندن نیستند/)).toBeVisible();
    edit(name, 'SAMPLE');
    flush();
    fireEvent.click(button('ذخیره روی این دستگاه'));
    expect(screen.getByRole('alert')).toBeVisible();
    expect(localStorage.getItem(key)).toBe(bad);
    expect(screen.getAllByLabelText(name)[0]).toHaveValue('SAMPLE');
  });

  it('only opens a legacy autosave on request and reuses the same row at the free limit', () => {
    const key = 'persian-tools.business-employment.v1';
    const old = {
      id: 'legacy',
      data: { employerName: 'Prior employer', additionalClauses: [], templateId: 'standard' },
      selectedPremiumClauses: [],
      createdAt: '2026-01-01',
      updatedAt: '2026-01-02',
    };
    const other = { ...old, id: 'other', updatedAt: '2026-01-01' };
    const raw = JSON.stringify([other, old]);
    localStorage.setItem(key, raw);
    render(<EmploymentContractForm />);
    expect(screen.getByLabelText('نام کارفرما *')).toHaveValue('');
    expect(screen.queryByText(/Prior employer/)).not.toBeInTheDocument();
    edit('نام کارفرما *', 'tab draft');
    flush();
    fireEvent.click(button('ذخیره روی این دستگاه'));
    expect(screen.getByRole('alert')).toHaveTextContent('سقف');
    expect(localStorage.getItem(key)).toBe(raw);
    fireEvent.change(screen.getByLabelText('باز کردن پیش‌نویس دستگاه'), {
      target: { value: 'legacy' },
    });
    fireEvent.click(button('باز کردن سند'));
    expect(screen.getByLabelText('نام کارفرما *')).toHaveValue('Prior employer');
    expect(localStorage.getItem(key)).toBe(raw);
    edit('نام کارفرما *', 'Updated');
    flush();
    const rows = JSON.parse(localStorage.getItem(key) ?? '[]');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual(other);
    expect(rows[1]).toMatchObject({
      id: old.id,
      createdAt: old.createdAt,
      data: { employerName: 'Updated' },
    });
  });
});

describe('form labels and civil defaults', () => {
  it.each([
    ['employment', EmploymentContractForm],
    ['sale', SaleAgreementForm],
    ['lease', LeaseAgreementForm],
    ['vehicle', VehicleSaleForm],
    ['salon', SalonContractForm],
    ['certificate', WorkCertificateForm],
    ['letter', FormalLetterForm],
  ] as const)(
    'associates the visible date label and calendar with each %s date control',
    (_, Form) => {
      const { container } = render(<Form />);
      const dates = container.querySelectorAll<HTMLInputElement>('input[type="date"]');
      expect(dates.length).toBeGreaterThan(0);
      for (const date of dates) {
        expect(date.labels?.length).toBe(1);
        expect(date).toHaveAttribute('aria-description', expect.stringContaining('میلادی'));
      }
    },
  );

  it('exposes named party groups, a labelled selector and keyboard-reachable validation', () => {
    render(<EmploymentContractForm />);
    const employer = screen.getByRole('group', { name: 'کارفرما' });
    const employee = screen.getByRole('group', { name: 'کارمند' });
    expect(within(employer).getByLabelText('آدرس *')).not.toBe(
      within(employee).getByLabelText('آدرس *'),
    );
    expect(screen.getByRole('combobox', { name: 'نوع قرارداد' })).toBeVisible();
    fireEvent.click(button('دانلود'));
    expect(document.activeElement).toHaveTextContent('نام کارفرما الزامی است');
    expect(document.activeElement).not.toBe(document.body);
  });

  it.each([
    [SaleAgreementForm, 'تاریخ قرارداد *'],
    [WorkCertificateForm, 'تاریخ صدور *'],
    [FormalLetterForm, 'تاریخ *'],
  ] as const)('computes a new civil date at form activation, in Tehran', (Form, name) => {
    const first = render(<Form />);
    expect(screen.getByLabelText(name)).toHaveValue('2026-03-21');
    expect(screen.getAllByText(/میلادی/).length).toBeGreaterThan(0);
    first.unmount();
    vi.setSystemTime(new Date('2026-03-21T20:30:01Z'));
    render(<Form />);
    expect(screen.getByLabelText(name)).toHaveValue('2026-03-22');
  });
});
