'use client';

import { useState, useCallback } from 'react';
import { PDFDocument, rgb } from 'pdf-lib';
import { Card } from '@/components/ui';
import Input from '@/shared/ui/Input';
import Button from '@/shared/ui/Button';
import { formatMoneyFa, parsePositiveDecimal } from '@/shared/utils';
import { createInvoiceFont, finishInvoiceFonts } from '@/lib/invoice-tools/rtl-pdf';

type ReportType = 'check_penalty' | 'mahr' | 'debt_adjustment';

const REPORT_TYPES: Record<ReportType, string> = {
  check_penalty: 'گزارش برآورد خسارت تأخیر تأدیه چک',
  mahr: 'گزارش برآورد مهریه وجه رایج',
  debt_adjustment: 'گزارش تعدیل بدهی',
};

const REPORT_LABELS: Record<ReportType, string[]> = {
  check_penalty: ['مبلغ اصلی چک (تومان)', 'شاخص ماه سررسید چک', 'شاخص ماه پرداخت چک'],
  mahr: ['مبلغ مهریه به وجه رایج (تومان)', 'شاخص سال وقوع عقد', 'شاخص سال قبل از پرداخت'],
  debt_adjustment: ['مبلغ اصلی بدهی (تومان)', 'تاریخ سررسید', 'نرخ تعدیل (%)', 'تاریخ پرداخت'],
};

const INVALID_NUMBER = 'یک عدد بزرگ‌تر از صفر وارد کنید.';

function calculateCheckPenalty(principal: number, dueIndex: number, payIndex: number) {
  if (principal <= 0 || dueIndex <= 0 || payIndex <= 0) {
    return null;
  }
  const ratio = payIndex / dueIndex;
  const total = principal * ratio;
  if (!Number.isFinite(ratio) || !Number.isFinite(total) || total <= 0) {
    return null;
  }
  return { principal, penalty: total - principal, total, ratio };
}

function calculateMahr(
  mahrAmount: number,
  marriageIndex: number,
  previousPaymentYearIndex: number,
) {
  if (mahrAmount <= 0 || marriageIndex <= 0 || previousPaymentYearIndex <= 0) {
    return null;
  }
  const ratio = previousPaymentYearIndex / marriageIndex;
  const mahrToday = mahrAmount * ratio;
  if (!Number.isFinite(ratio) || !Number.isFinite(mahrToday) || mahrToday <= 0) {
    return null;
  }
  return { mahrAmount, mahrToday, ratio, increase: mahrToday - mahrAmount };
}

function calculateDebtAdjustment(principal: number, adjustmentRate: number) {
  if (principal <= 0 || adjustmentRate <= 0) {
    return null;
  }
  const adjustment = principal * (adjustmentRate / 100);
  return { principal, adjustment, total: principal + adjustment, rate: adjustmentRate };
}

async function generateReportPdf(
  reportType: ReportType,
  inputs: Record<string, string>,
  result: Record<string, number>,
) {
  const pdfDoc = await PDFDocument.create();

  const resp = await fetch('/fonts/Vazirmatn-Regular.ttf');
  if (!resp.ok) {
    throw new Error('Report font unavailable');
  }

  const font = await createInvoiceFont(pdfDoc, new Uint8Array(await resp.arrayBuffer()));
  const page = pdfDoc.addPage([595, 842]);
  const { width } = page.getSize();

  let y = 800;

  const drawRight = (
    text: string,
    yPos: number,
    options?: { size?: number; color?: ReturnType<typeof rgb> },
  ) => {
    font.draw(page, text, {
      right: width - 50,
      y: yPos,
      size: options?.size ?? 12,
      color: options?.color ?? rgb(0, 0, 0),
    });
  };

  const drawLine = (yPos: number) => {
    page.drawLine({
      start: { x: 50, y: yPos },
      end: { x: width - 50, y: yPos },
      thickness: 0.5,
      color: rgb(0.8, 0.8, 0.8),
    });
  };

  drawRight(REPORT_TYPES[reportType], y, { size: 18, color: rgb(0.15, 0.35, 0.65) });
  y -= 10;
  drawLine(y);
  y -= 25;

  const now = new Date();
  const dateStr = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}`;
  drawRight(`تاریخ گزارش: ${dateStr}`, y, { size: 10, color: rgb(0.4, 0.4, 0.4) });
  y -= 30;

  drawRight('فرضیات ورودی', y, { size: 14, color: rgb(0.15, 0.35, 0.65) });
  y -= 5;
  drawLine(y);
  y -= 20;

  const labels = REPORT_LABELS[reportType];
  const inputValues = Object.values(inputs);
  labels.forEach((label, i) => {
    const val = inputValues[i] ?? '';
    drawRight(`${label}: ${val}`, y, { size: 11 });
    y -= 18;
  });
  y -= 10;

  drawRight('فرمول محاسبه', y, { size: 14, color: rgb(0.15, 0.35, 0.65) });
  y -= 5;
  drawLine(y);
  y -= 20;

  const formulas: Record<ReportType, string> = {
    check_penalty: '(شاخص ماه پرداخت / شاخص ماه سررسید) × اصل مبلغ = مبلغ کل برآوردی',
    mahr: '(شاخص سال قبل از پرداخت / شاخص سال وقوع عقد) × اصل مهریه = مبلغ برآوردی',
    debt_adjustment: 'مبلغ اصلی + (مبلغ اصلی * نرخ تعدیل / 100) = مبلغ نهایی',
  };
  drawRight(formulas[reportType], y, { size: 10 });
  y -= 30;

  drawRight('نتیجه محاسبه', y, { size: 14, color: rgb(0.15, 0.35, 0.65) });
  y -= 5;
  drawLine(y);
  y -= 20;

  const resultEntries = Object.entries(result);
  const resultLabels: Record<string, string> = {
    principal: 'مبلغ اصلی',
    penalty: 'خسارت / افزایش',
    total: 'مبلغ نهایی',
    ratio: 'نسبت',
    mahrAmount: 'اصل مبلغ مهریه',
    mahrToday: 'برآورد مهریه',
    increase: 'افزایش بر اساس تورم',
    adjustment: 'مبلغ تعدیل',
    rate: 'نرخ تعدیل (%)',
  };

  resultEntries.forEach(([key, value]) => {
    const label = resultLabels[key] ?? key;
    let displayValue = `${formatMoneyFa(value)} تومان`;
    if (key === 'ratio') {
      displayValue = value.toFixed(4);
    } else if (key === 'rate') {
      displayValue = `${value}٪`;
    }
    drawRight(`${label}: ${displayValue}`, y, { size: 12 });
    y -= 20;
  });
  y -= 15;

  drawLine(y);
  y -= 20;

  const disclaimers = [
    'این گزارش صرفاً جهت اطلاع‌رسانی است و جایگزین حکم دادگاه نیست.',
    'برای اعداد قطعی با مراجع ذیصلاح مشورت کنید.',
    'مبنای محاسبه، مقادیری است که کاربر وارد کرده است.',
  ];
  disclaimers.forEach((d) => {
    drawRight(d, y, { size: 9, color: rgb(0.6, 0.6, 0.6) });
    y -= 15;
  });
  y -= 15;

  drawLine(y);
  y -= 20;

  drawRight('PersianToolbox.ir | جعبه ابزار فارسی', y, { size: 10, color: rgb(0.4, 0.4, 0.6) });

  await finishInvoiceFonts(pdfDoc, [font]);
  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `report-${reportType}-${dateStr.replace(/\//g, '-')}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ReportGenerator() {
  const [reportType, setReportType] = useState<ReportType>('check_penalty');
  const [loading, setLoading] = useState(false);
  const [exportError, setExportError] = useState(false);

  const [principal, setPrincipal] = useState('');
  const [dueIndex, setDueIndex] = useState('');
  const [payIndex, setPayIndex] = useState('');

  const [mahrAmount, setMahrAmount] = useState('');
  const [marriageIndex, setMarriageIndex] = useState('');
  const [previousPaymentIndex, setPreviousPaymentIndex] = useState('');

  const [debtAmount, setDebtAmount] = useState('');
  const [debtDate, setDebtDate] = useState('');
  const [adjustmentRate, setAdjustmentRate] = useState('');
  const [paymentDate, setPaymentDate] = useState('');

  const dueIndexValue = parsePositiveDecimal(dueIndex);
  const payIndexValue = parsePositiveDecimal(payIndex);
  const principalValue = parsePositiveDecimal(principal);

  const marriageIndexValue = parsePositiveDecimal(marriageIndex);
  const previousPaymentIndexValue = parsePositiveDecimal(previousPaymentIndex);
  const mahrAmountValue = parsePositiveDecimal(mahrAmount);

  const debtNum = parseFloat(debtAmount.replace(/,/g, '')) || 0;
  const rateNum = parseFloat(adjustmentRate) || 0;

  const checkResult = calculateCheckPenalty(
    principalValue ?? 0,
    dueIndexValue ?? 0,
    payIndexValue ?? 0,
  );
  const mahrResult = calculateMahr(
    mahrAmountValue ?? 0,
    marriageIndexValue ?? 0,
    previousPaymentIndexValue ?? 0,
  );
  const debtResult = calculateDebtAdjustment(debtNum, rateNum);

  const handleGenerate = useCallback(async () => {
    setLoading(true);
    setExportError(false);
    try {
      if (reportType === 'check_penalty' && checkResult) {
        await generateReportPdf(
          'check_penalty',
          {
            principal: principal.trim(),
            dueIndex: String(dueIndexValue),
            payIndex: String(payIndexValue),
          },
          checkResult,
        );
      } else if (reportType === 'mahr' && mahrResult) {
        await generateReportPdf(
          'mahr',
          {
            mahrAmount: mahrAmount.trim(),
            marriageIndex: String(marriageIndexValue),
            previousPaymentIndex: String(previousPaymentIndexValue),
          },
          mahrResult,
        );
      } else if (reportType === 'debt_adjustment' && debtResult) {
        await generateReportPdf(
          'debt_adjustment',
          {
            debtAmount,
            debtDate,
            adjustmentRate,
            paymentDate,
          },
          debtResult,
        );
      }
    } catch {
      setExportError(true);
    } finally {
      setLoading(false);
    }
  }, [
    reportType,
    checkResult,
    mahrResult,
    debtResult,
    principal,
    mahrAmount,
    dueIndexValue,
    payIndexValue,
    marriageIndexValue,
    previousPaymentIndexValue,
    debtAmount,
    debtDate,
    adjustmentRate,
    paymentDate,
  ]);

  const selectClasses =
    'w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden';

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden section-surface p-6 md:p-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgb(var(--color-primary-rgb)/0.15),transparent_55%)]" />
        <div className="relative space-y-4">
          <h1 className="text-3xl md:text-4xl font-bold text-(--text-primary)">
            ساخت گزارش مالی و حقوقی
          </h1>
          <p className="text-base md:text-lg text-(--text-muted) leading-relaxed">
            گزارش حرفه‌ای PDF از محاسبات مالی و حقوقی با فرمت قابل چاپ
          </p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6 space-y-4">
          <h2 className="text-lg font-semibold text-(--text-primary)">نوع گزارش</h2>
          <div className="space-y-3">
            <div>
              <label htmlFor="report-type" className="text-sm text-(--text-muted)">
                نوع گزارش را انتخاب کنید
              </label>
              <select
                id="report-type"
                value={reportType}
                onChange={(e) => {
                  setReportType(e.target.value as ReportType);
                  setExportError(false);
                }}
                className={selectClasses}
                aria-label="نوع گزارش"
              >
                <option value="check_penalty">{REPORT_TYPES.check_penalty}</option>
                <option value="mahr">{REPORT_TYPES.mahr}</option>
                <option value="debt_adjustment">{REPORT_TYPES.debt_adjustment}</option>
              </select>
            </div>

            {reportType === 'check_penalty' && (
              <>
                <Input
                  label="مبلغ اصلی چک (تومان)"
                  aria-label="مبلغ اصلی چک"
                  inputMode="decimal"
                  value={principal}
                  onChange={(e) => setPrincipal(e.target.value)}
                  error={principal.trim() && principalValue === null ? INVALID_NUMBER : ''}
                />
                <p className="text-sm text-(--text-muted)">
                  شاخص‌های ماه سررسید و پرداخت را از یک جدول و با سال پایهٔ یکسان وارد کنید.
                </p>
                <Input
                  label="شاخص ماه سررسید چک"
                  inputMode="decimal"
                  value={dueIndex}
                  onChange={(e) => setDueIndex(e.target.value)}
                  error={dueIndex.trim() && dueIndexValue === null ? INVALID_NUMBER : ''}
                />
                <Input
                  label="شاخص ماه پرداخت چک"
                  inputMode="decimal"
                  value={payIndex}
                  onChange={(e) => setPayIndex(e.target.value)}
                  error={payIndex.trim() && payIndexValue === null ? INVALID_NUMBER : ''}
                />
              </>
            )}

            {reportType === 'mahr' && (
              <>
                <Input
                  label="مبلغ مهریه به وجه رایج (تومان)"
                  aria-label="مبلغ مهریه به وجه رایج"
                  inputMode="decimal"
                  value={mahrAmount}
                  onChange={(e) => setMahrAmount(e.target.value)}
                  error={mahrAmount.trim() && mahrAmountValue === null ? INVALID_NUMBER : ''}
                />
                <p className="text-sm text-(--text-muted)">
                  شاخص‌های سال وقوع عقد و سال قبل از پرداخت را از یک جدول و با سال پایهٔ یکسان وارد
                  کنید.
                </p>
                <Input
                  label="شاخص سال وقوع عقد"
                  inputMode="decimal"
                  value={marriageIndex}
                  onChange={(e) => setMarriageIndex(e.target.value)}
                  error={marriageIndex.trim() && marriageIndexValue === null ? INVALID_NUMBER : ''}
                />
                <Input
                  label="شاخص سال قبل از پرداخت"
                  inputMode="decimal"
                  value={previousPaymentIndex}
                  onChange={(e) => setPreviousPaymentIndex(e.target.value)}
                  error={
                    previousPaymentIndex.trim() && previousPaymentIndexValue === null
                      ? INVALID_NUMBER
                      : ''
                  }
                />
              </>
            )}

            {reportType === 'debt_adjustment' && (
              <>
                <Input
                  label="مبلغ اصلی بدهی (تومان)"
                  value={debtAmount}
                  onChange={(e) => setDebtAmount(e.target.value)}
                  placeholder="مثال: ۱۰۰,۰۰۰,۰۰۰"
                  aria-label="مبلغ اصلی بدهی"
                />
                <Input
                  label="تاریخ سررسید"
                  value={debtDate}
                  onChange={(e) => setDebtDate(e.target.value)}
                  placeholder="مثال: ۱۴۰۴/۰۱/۱۵"
                  aria-label="تاریخ سررسید"
                />
                <Input
                  label="نرخ تعدیل (٪)"
                  value={adjustmentRate}
                  onChange={(e) => setAdjustmentRate(e.target.value)}
                  placeholder="مثال: ۲۰"
                  aria-label="نرخ تعدیل"
                />
                <Input
                  label="تاریخ پرداخت"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  placeholder="مثال: ۱۴۰۵/۰۳/۰۱"
                  aria-label="تاریخ پرداخت"
                />
              </>
            )}

            <div className="pt-2">
              <Button
                onClick={handleGenerate}
                isLoading={loading}
                disabled={
                  (reportType === 'check_penalty' && !checkResult) ||
                  (reportType === 'mahr' && !mahrResult) ||
                  (reportType === 'debt_adjustment' && !debtResult)
                }
                fullWidth
              >
                دانلود گزارش PDF
              </Button>
              {exportError ? (
                <p role="alert" className="mt-2 text-sm text-danger">
                  ساخت گزارش PDF انجام نشد. دوباره تلاش کنید.
                </p>
              ) : null}
            </div>
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <h2 className="text-lg font-semibold text-(--text-primary)">پیش‌نمایش گزارش</h2>
          {reportType === 'check_penalty' && checkResult ? (
            <div className="space-y-3" role="region" aria-label="پیش‌نمایش گزارش">
              <div className="flex items-center justify-between py-2 border-b border-(--border-light)">
                <span className="text-sm text-(--text-muted)">مبلغ اصلی چک</span>
                <span className="text-sm font-bold text-(--text-primary)">
                  {formatMoneyFa(checkResult.principal)} تومان
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-(--border-light)">
                <span className="text-sm text-(--text-muted)">خسارت تأخیر تأدیه</span>
                <span className="text-sm font-bold text-success">
                  {formatMoneyFa(checkResult.penalty)} تومان
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-(--border-light)">
                <span className="text-sm text-(--text-muted)">نسبت افزایش</span>
                <span className="text-sm font-bold text-(--text-primary)">
                  {checkResult.ratio.toFixed(4)}
                </span>
              </div>
              <div className="pt-2">
                <div className="flex items-center justify-between py-2 border-b border-(--border-light)">
                  <span className="text-sm font-semibold text-(--text-primary)">
                    مبلغ کل برآوردی
                  </span>
                  <span className="text-lg font-bold text-success">
                    {formatMoneyFa(checkResult.total)} تومان
                  </span>
                </div>
              </div>
            </div>
          ) : null}
          {reportType === 'mahr' && mahrResult ? (
            <div className="space-y-3" role="region" aria-label="پیش‌نمایش گزارش مهریه">
              <div className="flex items-center justify-between py-2 border-b border-(--border-light)">
                <span className="text-sm text-(--text-muted)">مبلغ اصلی مهریه</span>
                <span className="text-sm font-bold text-(--text-primary)">
                  {formatMoneyFa(mahrResult.mahrAmount)} تومان
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-(--border-light)">
                <span className="text-sm text-(--text-muted)">افزایش بر اساس تورم</span>
                <span className="text-sm font-bold text-success">
                  {formatMoneyFa(mahrResult.increase)} تومان
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-(--border-light)">
                <span className="text-sm text-(--text-muted)">نسبت افزایش</span>
                <span className="text-sm font-bold text-(--text-primary)">
                  {mahrResult.ratio.toFixed(4)}
                </span>
              </div>
              <div className="pt-2">
                <div className="flex items-center justify-between py-2 border-b border-(--border-light)">
                  <span className="text-sm font-semibold text-(--text-primary)">برآورد مهریه</span>
                  <span className="text-lg font-bold text-success">
                    {formatMoneyFa(mahrResult.mahrToday)} تومان
                  </span>
                </div>
              </div>
            </div>
          ) : null}
          {reportType === 'debt_adjustment' && debtResult ? (
            <div className="space-y-3" role="region" aria-label="پیش‌نمایش گزارش تعدیل بدهی">
              <div className="flex items-center justify-between py-2 border-b border-(--border-light)">
                <span className="text-sm text-(--text-muted)">مبلغ اصلی بدهی</span>
                <span className="text-sm font-bold text-(--text-primary)">
                  {formatMoneyFa(debtResult.principal)} تومان
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-(--border-light)">
                <span className="text-sm text-(--text-muted)">مبلغ تعدیل</span>
                <span className="text-sm font-bold text-success">
                  {formatMoneyFa(debtResult.adjustment)} تومان
                </span>
              </div>
              <div className="pt-2">
                <div className="flex items-center justify-between py-2 border-b border-(--border-light)">
                  <span className="text-sm font-semibold text-(--text-primary)">مبلغ نهایی</span>
                  <span className="text-lg font-bold text-success">
                    {formatMoneyFa(debtResult.total)} تومان
                  </span>
                </div>
              </div>
            </div>
          ) : null}
          {!checkResult && reportType === 'check_penalty' && (
            <div className="text-center py-8 text-(--text-muted)">
              اطلاعات را وارد کنید تا پیش‌نمایش نمایش داده شود.
            </div>
          )}
          {!mahrResult && reportType === 'mahr' && (
            <div className="text-center py-8 text-(--text-muted)">
              اطلاعات را وارد کنید تا پیش‌نمایش نمایش داده شود.
            </div>
          )}
          {!debtResult && reportType === 'debt_adjustment' && (
            <div className="text-center py-8 text-(--text-muted)">
              اطلاعات را وارد کنید تا پیش‌نمایش نمایش داده شود.
            </div>
          )}
          <div className="rounded-md bg-(--bg-subtle) p-3 text-xs text-(--text-muted)">
            ⚠️ این گزارش صرفاً جهت اطلاع‌رسانی است و جایگزین حکم دادگاه نیست.
          </div>
        </Card>
      </div>
    </div>
  );
}
