import { describe, expect, it } from 'vitest';
import { contractTextToHtml } from '@/lib/contract-tools/export/html';
import { renderConstructionContractor, renderRentalLease } from '@/lib/contract-tools/render';
import {
  constructionContractorTemplate,
  rentalLeaseTemplate,
} from '@/lib/contract-tools/templates';
import { validateClauseDetails, validateConstructionContractor } from '@/lib/contract-tools/types';
import { leaseSample } from '../fixtures/contract-samples';

const base = { contractAmount: '۱۲۳٬۴۵۶٬۷۸۹', advancePayment: '٢٣٤٥٦٧٨٩' };
const schedule = (rows: { milestone: string; amount: string }[], balanceDue = 'تحویل نهایی') =>
  JSON.stringify({ version: 1, rows, balanceDue });
const terms = (paymentStructure: string) => ({ ...base, paymentStructure });
const contract = (inputs: Record<string, string>) =>
  renderConstructionContractor(constructionContractorTemplate, inputs, [], false);

describe('payment stages are reconciled against the contract amount', () => {
  it.each([
    '۳۰٪ پیش‌پرداخت + ۴۰٪ حین کار + ۳۰٪ تحویل',
    '30/40/30',
    '{',
    '{"version":1,"rows":[null]}',
    schedule([{ milestone: 'پایان کار', amount: '۱۰۰۰۰۰۰۰۱' }]),
    schedule([{ milestone: 'پایان کار', amount: '-1' }]),
    schedule([{ milestone: 'پایان کار', amount: '۲٫۵' }]),
    schedule([{ milestone: 'پایان کار', amount: '۰' }]),
    schedule([{ milestone: '  ', amount: '۴۰۰۰' }]),
    schedule([{ milestone: '۴۰ درصد حین کار', amount: '۴۰۰۰' }]),
    schedule([], '۳۰٪ هنگام پایان'),
    schedule([], '30/40/30'),
    schedule([], '۵۰۰۰ تومان'),
    schedule([], 'پیش‌پرداخت'),
    schedule([], 'مرحله اول\nماده ۲ - دیگر:'),
    schedule([], '۴۰ درصد پایان'),
    schedule([], '۱۰۰۰۰۰۰'),
    schedule([], 'تحویل ۵۰۰۰۰۰۰'),
    schedule([], ' '),
  ])('blocks legacy, malformed or conflicting terms %s without printing them', (raw) => {
    const values = terms(raw);
    expect(validateConstructionContractor(values)['paymentStructure']).toBeTruthy();
    expect(contract(values)).not.toContain(raw);
  });

  it('shows exact amounts, calculated shares and a zero closing balance without changing tomans', () => {
    const values = terms(schedule([{ milestone: 'اجرای سازه', amount: '۴۰٬۰۰۰٬۰۰۰' }]));
    expect(validateConstructionContractor(values)['paymentStructure']).toBeUndefined();
    const text = contract(values);
    expect(text).toContain('پیش‌پرداخت');
    expect(text).toContain('۲۳۴۵۶۷۸۹ تومان');
    expect(text).toContain('۴۰۰۰۰۰۰۰ تومان');
    expect(text).toContain('۶۰۰۰۰۰۰۰ تومان');
    expect(text).toContain('مانده');
    expect(text).toContain('تحویل نهایی');
    expect(text).toContain('اجرا');
    expect(text).toContain('٪');
    expect(text).toContain('مانده ۰ تومان');
    expect(text).not.toContain('ریال');
    expect(text).not.toContain('balanceDue');
  });

  it('allows civil dates and numbered stages and never implies a full share for a partial payment', () => {
    for (const balanceDue of ['۱۴۰۵/۰۱/۱۲', 'تحویل در ۱۴۰۵/۱/۲', '2027-01-02', 'فاز ۲']) {
      const values = terms(schedule([], balanceDue));
      expect(validateConstructionContractor(values)['paymentStructure']).toBeUndefined();
      expect(contract(values)).toContain('۱۰۰۰۰۰۰۰۰ تومان');
    }
    const text = contract({
      contractAmount: '9007199254740991',
      advancePayment: '9007199254740990',
      paymentStructure: schedule([]),
    });
    expect(text).toContain('کمتر از ۰٫۰۱٪');
    expect(text).toContain('بیش از ۹۹٫۹۹٪');
    expect(text).not.toContain('۱۰۰٪');
  });

  it('uses the exact balance for a maximal amount without float loss or a duplicate closing payment', () => {
    const values = {
      contractAmount: '9007199254740991',
      advancePayment: '9007199254740990',
      paymentStructure: schedule([{ milestone: 'تحویل', amount: '١' }], ''),
    };
    expect(validateConstructionContractor(values)['paymentStructure']).toBeUndefined();
    const text = contract(values);
    expect(text).toContain('تحویل');
    expect(text.match(/مانده ۰ تومان/g)).toHaveLength(1);
    expect(text).not.toContain('NaN');
    expect(text).not.toContain('Infinity');
    expect(
      validateConstructionContractor({ ...values, advancePayment: values.contractAmount })[
        'paymentStructure'
      ],
    ).toBeTruthy();
  });
});

describe('guarantor inputs belong to the selected lease clause', () => {
  const clause = rentalLeaseTemplate.optionalClauses.find(
    (item) => item.id === 'optional-guarantor',
  );
  if (!clause) {
    throw new Error('Missing guarantor clause');
  }
  const fields = clause.details ?? [];
  const values = {
    guarantorName: 'ضامن <نمونه>',
    guarantorNationalId: leaseSample.tenantNationalId,
    parkingNumber: 'P-183',
  };
  it('requires a name and a valid national code when enabled', () => {
    expect(fields.map(({ id }) => id)).toEqual(['guarantorName', 'guarantorNationalId']);
    expect(Object.keys(validateClauseDetails(fields, {}))).toHaveLength(2);
    expect(
      validateClauseDetails(fields, { guarantorName: '...', guarantorNationalId: '۱۲۳' }),
    ).toMatchObject({
      guarantorName: expect.any(String),
      guarantorNationalId: expect.any(String),
    });
    expect(validateClauseDetails(fields, values)).toEqual({});
    expect(validateClauseDetails([], {})).toEqual({});
  });

  it('retains the parking number, escapes user text, and omits inactive details', () => {
    const selected = renderRentalLease(
      rentalLeaseTemplate,
      values,
      [clause.id, 'optional-parking'],
      false,
    );
    expect(selected).toContain(values.guarantorName);
    expect(selected).not.toContain('کد ملی: ...');
    expect(selected).toContain('P-۱۸۳');
    const html = contractTextToHtml(selected, false);
    expect(html).toContain('ضامن &lt;نمونه&gt;');
    expect(html).not.toContain('<نمونه>');
    const without = renderRentalLease(rentalLeaseTemplate, values, ['optional-parking'], false);
    expect(without).not.toContain(values.guarantorName);
    expect(without).not.toContain(values.guarantorNationalId);
    expect(without).toContain('P-۱۸۳');
  });
});
