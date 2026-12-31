import { getFinanceDataVersion } from '@/lib/finance-data-version';
import { getToolByPathOrThrow } from '@/lib/tools-registry';
import BonusCalculator from '@/components/features/finance/BonusCalculator';
import LeaveCalculator from '@/components/features/finance/LeaveCalculator';
import SeveranceCalculator from '@/components/features/finance/SeveranceCalculator';
import { describe, expect, it, vi } from 'vitest';
import { render, fireEvent, screen, within } from '@testing-library/react';
import InsuranceCalculator from '@/components/features/finance/InsuranceCalculator';
import HiringCostCalculator from '@/components/features/finance/HiringCostCalculator';
import { getSavedFinanceCalculations } from '@/shared/analytics/financeSaved';
import { formatMoneyFa } from '@/shared/utils/numbers';

vi.mock('@/shared/ui/SaveScenarioButton', () => ({
  default: ({ input, output }: { input: unknown; output: unknown }) => (
    <button type="button" data-testid="save">
      {JSON.stringify({ input, output })}
    </button>
  ),
}));
function fill(id: string, value: string) {
  const el = document.getElementById(id);
  if (!el) throw new Error(id);
  fireEvent.change(el, { target: { value } });
}
function amount(label: string, value: number) {
  const row = screen.getByText(label).parentElement;
  if (!row) throw new Error(label);
  expect(within(row).getByText(`${formatMoneyFa(value)} تومان`)).toBeVisible();
}
describe('ordinary insured payroll', () => {
  it('counts unemployment only once inside the employer share', () => {
    render(<InsuranceCalculator />);
    fill('ins-salary', '10000000');
    amount('جمع سهم کارگر', 700000);
    amount('جمع سهم کارفرما', 2300000);
    expect(screen.getByText(`${formatMoneyFa(3000000)} تومان`)).toBeVisible();
  });
  it('includes declared insured benefits up to the monthly ceiling and saves them', () => {
    render(<InsuranceCalculator />);
    fill('ins-salary', '۱۰٬۰۰۰٬۰۰۰');
    fill('ins-benefits', '٣٠٠٠٠٠٠٠');
    amount('جمع سهم کارگر', 2800000);
    const saved = JSON.parse(screen.getByTestId('save').textContent ?? '{}');
    expect(saved.input).toMatchObject({ grossSalary: 10000000, benefits: 30000000 });
    expect(saved.output).toMatchObject({
      insuranceBase: 40000000,
      employee: { total: 2800000 },
      employer: { total: 9200000 },
    });
    fill('ins-benefits', '150000000');
    amount('جمع سهم کارفرما', 26_767_136);
  });
  it('removes results and save on malformed optional amounts and recovers', () => {
    render(<InsuranceCalculator />);
    fill('ins-salary', '20000000');
    for (const invalid of ['1e8', '-2', '2x', '1,00', '۱٫۵', '9007199254740992']) {
      fill('ins-benefits', invalid);
      expect(screen.queryByTestId('save')).toBeNull();
      expect(screen.getByRole('alert')).toBeVisible();
    }
    fill('ins-benefits', '');
    amount('جمع سهم کارگر', 1400000);
  });
  it('applies the same ceiling to hiring costs', () => {
    render(<HiringCostCalculator />);
    fill('hc-salary', '150000000');
    amount('بیمه کارفرما (۲۳٪)', 26_767_136);
  });
  it('includes insured cash allowances and rejects malformed amounts in hiring', () => {
    render(<HiringCostCalculator />);
    fill('hc-salary', '۲۰٬۰۰۰٬۰۰۰');
    fill('hc-food', '۱۰۰۰۰۰۰');
    fill('hc-housing', '٢٠٠٠٠٠٠');
    amount('بیمه کارفرما (۲۳٪)', 5290000);
    fill('hc-food', '-100');
    expect(screen.queryByRole('region', { name: 'نتیجه محاسبه هزینه استخدام' })).toBeNull();
    expect(screen.getByRole('alert')).toBeVisible();
  });
  it('does not present old double charges as current results or rewrite storage', () => {
    const key = 'persiantoolbox.finance.saved.v1:guest';
    const raw = JSON.stringify([
      {
        id: 'legacy1',
        tool: 'insurance-calculator',
        title: 'بیمه',
        summary: 'wrong total',
        createdAt: 1,
        output: { employee: { total: 2600000 } },
      },
    ]);
    localStorage.setItem(key, raw);
    try {
      const [item] = getSavedFinanceCalculations('insurance-calculator', 'guest');
      if (!item) {
        throw new Error('Missing saved scenario');
      }
      expect(item).not.toHaveProperty('output');
      expect(item.summary).toContain('محاسبه مجدد');
      expect(item.summary).not.toContain('wrong total');
      expect(localStorage.getItem(key)).toBe(raw);
    } finally {
      localStorage.removeItem(key);
    }
  });
});

function result() {
  return JSON.parse(screen.getByTestId('save').textContent ?? '{}').output;
}
describe('ordinary labour estimates for 1405', () => {
  it('caps only the annual award and prorates it without invented extras', () => {
    render(<BonusCalculator />);
    fill('bonus-salary', '20000000');
    expect(result().annualBonus).toBe(40000000);
    fill('bonus-benefits', '۱۰۰۰۰۰۰۰');
    expect(result().annualBonus).toBe(49876650);
    fill('bonus-days', '73');
    expect(result().annualBonus).toBe(9975330);
    fill('bonus-days', '366');
    expect(screen.queryByTestId('save')).toBeNull();
    expect(screen.queryByText(/حق غذا/)).toBeNull();
  });
  it('calculates one month per year plus fractional service and separate unused leave', () => {
    render(<SeveranceCalculator />);
    fill('sev-salary', '10000000');
    fill('sev-years', '1');
    expect(result().severancePay).toBe(10000000);
    fill('sev-months', '۶');
    fill('sev-leave', '۳');
    expect(result()).toMatchObject({ severancePay: 15000000, leavePay: 1000000, total: 16000000 });
    fill('sev-months', '12');
    expect(screen.queryByTestId('save')).toBeNull();
    fill('sev-years', '0');
    fill('sev-months', '6');
    expect(result().severancePay).toBe(5000000);
  });
  it('uses ordinary leave, shows excess usage, and does not manufacture other entitlements', () => {
    render(<LeaveCalculator />);
    fill('leave-salary', '10000000');
    fill('leave-used', '10');
    expect(result()).toMatchObject({ annualLeave: 26, remainingLeave: 16, leaveValue: 5333333 });
    fill('leave-days', '۷۳');
    expect(result()).toMatchObject({ remainingLeave: 0, excess: 4.8 });
    expect(screen.getByText(/بیش از سهم/)).toBeVisible();
    expect(screen.queryByText('مرخصی عزاداری')).toBeNull();
    fill('leave-used', '-1');
    expect(screen.queryByTestId('save')).toBeNull();
  });
  it('budgets this year once and separates prior service from hiring cost', () => {
    render(<HiringCostCalculator />);
    fill('hc-salary', '20000000');
    amount('هزینه کل سالانه', 355200000);
    amount('هزینه کل ماهانه', 29600000);
    fill('hc-years', '۳');
    amount('هزینه کل سالانه', 355200000);
    amount('سنوات کل سابقه (خارج از جمع)', 60000000);
  });
});

it('keeps registry guidance consistent with the labour calculations', () => {
  for (const [route, expected] of [
    ['bonus-calculator', '۹۰ روز'],
    ['insurance-calculator', '۷٪'],
    ['hiring-cost', '۹۰ روز'],
    ['leave-calculator', '۲۶ روز کاری'],
  ]) {
    const text = JSON.stringify(getToolByPathOrThrow(`/tools/${route}`));
    expect(text).toContain(expected);
    expect(text).not.toMatch(
      /۱۳٪ بیمه تکمیلی|معادل یک ماه حقوق پایه است که سالانه|۱۵ روز و حداکثر|۲۳٪ و بیکاری ۳٪/,
    );
  }
});

it('publishes the corrected formula versions', () => {
  expect(getFinanceDataVersion('insurance')?.description).toContain('۷٪');
  expect(getFinanceDataVersion('bonus')?.description).toContain('۹۰ روز');
  expect(getFinanceDataVersion('leave')?.description).toContain('۲۶ روز کاری');
});
