import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import RetirementCalculator from '@/components/features/finance/RetirementCalculator';
import { getToolByPathOrThrow } from '@/lib/tools-registry';
import { formatMoneyFa } from '@/shared/utils/numbers';

const label = 'برآورد مستمری پایه ماهانه';
const saved = vi.hoisted(() => vi.fn());
vi.mock('@/shared/ui/SaveScenarioButton', () => ({
  default: (props: unknown) => (
    <button type="button" onClick={() => saved(props)}>
      ذخیره سناریو
    </button>
  ),
}));
afterEach(() => vi.clearAllMocks());
const fill = (id: string, value: string) => {
  const el = document.getElementById(id);
  expect(el, id).not.toBeNull();
  if (!el) throw new Error(id);
  fireEvent.change(el, { target: { value } });
};
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'محاسبه کن' }));
const amount = (title: string, value: number) => {
  const card = screen.getByText(title).parentElement;
  if (!card) throw new Error(title);
  expect(within(card).getByText(`${formatMoneyFa(value)} تومان`)).toBeVisible();
};
function start() {
  render(<RetirementCalculator />);
  fill('current-age', '40');
  fill('retirement-age', '41');
  fill('current-salary', '10000000');
  fill('annual-increase', '0');
  fill('contribution-rate', '7');
}
function insured(years: string, average: string, months = '۰') {
  fill('insured-years', years);
  fill('insured-months', months);
  fill('insured-average', average);
}
describe('separate contribution projection and article 77 base estimate', () => {
  it('projects only contributions without previous records, never invents a pension from age and salary', () => {
    start();
    submit();
    amount('حق بیمه ماهانه سال اول', 700000);
    amount('مجموع حق بیمه پرداختی', 8400000);
    expect(screen.queryByText(label)).toBeNull();
    expect(screen.getByText(/برای برآورد مستمری.*سابقه.*میانگین/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره سناریو' }));
    expect(saved).toHaveBeenCalledWith(
      expect.objectContaining({
        output: expect.objectContaining({
          totalContributions: 8400000,
          monthlyContribution: 700000,
          monthlyPension: null,
        }),
        summary: expect.not.stringMatching(/حقوق بازنشستگی|مستمری|۳۵٪/),
      }),
    );
  });
  it.each([
    ['۱۰', '۰', 4000000],
    ['۱۵', '۶', 6200000],
    ['٣٠', '٠', 12000000],
    ['۳۴', '۱۱', 13966667],
    ['۳۵', '۰', 14000000],
    ['۳۶', '۰', 14000000],
    ['۴۱', '۵', 14000000],
    ['۰', '۱', 33333],
  ] as const)(
    'uses insured average and actual history %s years %s months, capped at 35/30',
    (years, months, expected) => {
      start();
      fill('current-age', '50');
      fill('retirement-age', '63');
      insured(years, '۱۲٬۰۰۰٬۰۰۰', months);
      submit();
      amount(label, expected);
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.getByText(/احراز.*تعدیل/)).toBeVisible();
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره سناریو' }));
      const data = saved.mock.calls[0]?.[0];
      expect(data.output.monthlyPension).toBe(expected);
      expect(data.summary).toContain(formatMoneyFa(expected));
      expect(data.summary).toContain('پایه');
      fill('current-salary', '30000000');
      expect(screen.queryByText(label)).toBeNull();
      expect(screen.queryByRole('button', { name: 'ذخیره سناریو' })).toBeNull();
      submit();
      amount(label, expected);
    },
  );
  it('applies wage growth from year two and accepts Persian fractional percentages', () => {
    start();
    fill('retirement-age', '۴۲');
    fill('annual-increase', '۱۰');
    fill('contribution-rate', '۷٫۵');
    submit();
    amount('حق بیمه ماهانه سال اول', 750000);
    amount('مجموع حق بیمه پرداختی', 18900000);
    amount('حقوق ماهانه سال آخر دوره', 11000000);
  });
  it.each([
    ['insured-years', ''],
    ['insured-years', '۰'],
    ['insured-years', '۳۰٫۸'],
    ['insured-years', '-1'],
    ['insured-average', ''],
    ['insured-average', '۱٬۰۰٬۰۰۰'],
    ['insured-average', 'Infinity'],
    ['insured-average', '0'],
    ['insured-months', '12'],
    ['insured-months', '-1'],
    ['insured-months', '1.2'],
    ['retirement-age', '40'],
    ['retirement-age', '۹۹۹۹۹۹۹۹۹'],
    ['current-age', '-1'],
    ['current-salary', '۰'],
    ['current-salary', '۱۰e۶'],
    ['current-salary', '9999999999999999999999'],
    ['annual-increase', ''],
    ['contribution-rate', ''],
    ['contribution-rate', '100.1'],
  ])('does not present a stale amount or save invalid %s "%s"', (field, value) => {
    start();
    insured('30', '12000000');
    submit();
    amount(label, 12000000);
    fill(field, value);
    expect(screen.queryByText(label)).toBeNull();
    submit();
    expect(screen.getByRole('alert')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'ذخیره سناریو' })).toBeNull();
    expect(screen.queryByText(label)).toBeNull();
  });
  it('keeps registry content and the calculation description consistent with the named source', () => {
    const tool = getToolByPathOrThrow('/tools/retirement-calculator');
    const text = JSON.stringify(tool.content);
    expect(text).not.toMatch(/۳۵٪|سه سال آخر|۳ سال آخر/);
    expect(text).toContain('میانگین');
    expect(text).toContain('مشمول بیمه');
    start();
    expect(
      screen.getByRole('link', { name: /بخشنامه.*تأمین اجتماعی/ }).getAttribute('href'),
    ).toMatch(/^https:\/\/(?:www\.)?ssor\.ir\//);
  });
});
