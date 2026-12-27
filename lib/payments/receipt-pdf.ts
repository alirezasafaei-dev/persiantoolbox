import type { PaymentEntry } from '@/components/features/monetization/account-utils';
import { CREDIT_PLANS } from '@/lib/pricing/exportCredits';

export function paymentCurrency(currency?: string): string | undefined {
  if (currency === 'TOMAN') {
    return 'تومان';
  }
  if (currency === 'IRR') {
    return 'ریال';
  }
  return undefined;
}

export function canDownloadPaymentReceipt(payment: PaymentEntry): boolean {
  return (
    payment.status === 'completed' &&
    Boolean(paymentCurrency(payment.currency)) &&
    Number.isSafeInteger(payment.amount) &&
    payment.amount > 0 &&
    typeof payment.completedAt === 'number' &&
    Number.isFinite(payment.completedAt) &&
    payment.completedAt > 0 &&
    Number.isFinite(new Date(payment.completedAt).getTime()) &&
    /^[a-zA-Z0-9_-]{1,100}$/.test(payment.id)
  );
}

export function paymentPlanTitle(payment: PaymentEntry): string {
  // Older receipts did not store the checkout label. Never use a later catalog override for them.
  const recorded = payment.planTitle?.trim();
  if (recorded) {
    return recorded;
  }
  return CREDIT_PLANS.find((plan) => plan.id === payment.planId)?.title ?? 'نام طرح ثبت نشده است';
}

export async function createPaymentReceiptPdf(payment: PaymentEntry): Promise<Uint8Array> {
  if (!canDownloadPaymentReceipt(payment) || typeof payment.completedAt !== 'number') {
    throw new Error('Receipt unavailable');
  }
  const { createDocumentPdf } = await import('@/lib/document-pdf/download');
  const container = document.createElement('div');
  container.className = 'container';
  const append = (tag: 'h1' | 'p', value: string) => {
    const element = document.createElement(tag);
    element.textContent = value;
    container.append(element);
  };
  append('h1', 'رسید پرداخت پرشین تولباکس');
  append('p', 'شناسهٔ پیگیری پرداخت:');
  append('p', payment.id);
  append(
    'p',
    `مبلغ پرداخت ثبت‌شده: ${payment.amount.toLocaleString('fa-IR')} ${paymentCurrency(
      payment.currency,
    )}`,
  );
  append(
    'p',
    `تاریخ تأیید پرداخت: ${new Intl.DateTimeFormat('fa-IR', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Tehran',
    }).format(new Date(payment.completedAt))}`,
  );
  append('p', `طرح: ${paymentPlanTitle(payment)}`);
  if (payment.billingPeriod === 'yearly' && payment.periodDays === 365) {
    append('p', 'دوره اشتراک: ۳۶۵ روز');
  }
  append(
    'p',
    payment.delivered === true ? 'تحویل ثبت شده است.' : 'تحویل خرید هنوز تأیید نشده است.',
  );
  append(
    'p',
    'این رسید فقط تأیید ثبت پرداخت در پرشین تولباکس است؛ صورتحساب مالیاتی یا تأیید بانک نیست.',
  );
  return createDocumentPdf(container.outerHTML);
}
