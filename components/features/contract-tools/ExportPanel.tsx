'use client';
import { focusPurchaseTrigger } from '@/components/features/pricing/PurchaseDialog';
import { useRef, useState } from 'react';
import { downloadDocumentPdf } from '@/lib/document-pdf/download';
import { createContractDocx } from '@/lib/document-docx/contract';
import { downloadBlob } from '@/lib/contract-tools/export/docx';
import { contractTextToHtml } from '@/lib/contract-tools/export/html';
import { useExportToken } from '@/shared/hooks/useExportToken';
import { getExportProductConfig, type ExportProduct } from '@/lib/export-products';
import Link from 'next/link';

type Props = {
  renderedText: string;
  cleanText: string;
  templateId: string;
  isPremium: boolean;
  paidReady: boolean;
  onUpgrade?: () => void;
};

export function productForContract(templateId: string): ExportProduct | undefined {
  if (templateId === 'rental-lease') {
    return 'lease-agreement';
  }
  if (templateId === 'construction-contractor') {
    return 'construction-contractor';
  }
  return undefined;
}

export default function ExportPanel({
  renderedText,
  cleanText,
  templateId,
  isPremium,
  paidReady,
  onUpgrade,
}: Props) {
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const active = useRef(false);
  const exportToken = useExportToken();
  const product = productForContract(templateId);
  const filename = (suffix: string, extension: string) =>
    `contract-${templateId}-${suffix}.${extension}`;

  const run = async (format: 'txt' | 'pdf-draft' | 'pdf-clean' | 'docx') => {
    if (active.current) {
      return;
    }
    const paid = format === 'pdf-clean' || format === 'docx';
    if (!paidReady) {
      setError('ابتدا اطلاعات الزامی قرارداد را تکمیل کنید.');
      return;
    }
    if (paid && !product) {
      setError('خروجی حرفه‌ای این قالب در دسترس نیست.');
      return;
    }
    if (paid && !isPremium) {
      onUpgrade?.();
      return;
    }
    active.current = true;
    setError(null);
    exportToken.reset();
    setLoading(format);
    let reservationId: string | null = null;
    try {
      if (paid && product) {
        const authorization = await exportToken.requestToken(product);
        if (!authorization?.token) {
          setError('دسترسی یا اعتبار کافی برای خروجی حرفه‌ای ندارید.');
          return;
        }
        reservationId = authorization.reservationId;
      }
      if (format === 'txt') {
        downloadBlob(
          new Blob([renderedText], { type: 'text/plain;charset=utf-8' }),
          filename('draft', 'txt'),
        );
      } else if (format === 'docx') {
        const blob = await createContractDocx(contractTextToHtml(cleanText, false));
        downloadBlob(blob, filename('final', 'docx'));
      } else {
        const draft = format === 'pdf-draft';
        await downloadDocumentPdf(
          contractTextToHtml(draft ? renderedText : cleanText, draft),
          filename(draft ? 'draft' : 'final', 'pdf'),
          { contract: true },
        );
      }
      if (reservationId) {
        await exportToken.confirmExport(reservationId);
      }
    } catch {
      if (reservationId) {
        await exportToken.cancelReservation(reservationId);
      }
      setError(
        'خروجی ساخته نشد. لطفاً دوباره تلاش کنید؛ در صورت ناموفق بودن، اعتبار رزروشده آزاد می‌شود.',
      );
    } finally {
      active.current = false;
      setLoading(null);
    }
  };
  const disabled = loading !== null || !paidReady;
  const buttonClass =
    'rounded-md border border-(--border-light) bg-(--surface-1) p-4 text-right hover:border-primary transition-colors disabled:opacity-50';
  const cost = product
    ? getExportProductConfig(product).cleanExportCredits.toLocaleString('fa-IR')
    : '۲';
  const paidDescription = isPremium
    ? `بدون واترمارک — ${cost} اعتبار`
    : `${cost} اعتبار — نیاز به دسترسی حرفه‌ای`;
  return (
    <div className="space-y-4">
      <h3 className="text-base font-bold text-(--text-primary)">دانلود خروجی</h3>
      {(exportToken.error ?? error) ? (
        <div
          role="alert"
          className="rounded-md bg-danger/10 border border-danger/20 p-3 text-sm text-danger"
        >
          {exportToken.error ?? error}{' '}
          <Link href="/account" className="underline">
            حساب و اعتبار
          </Link>
        </div>
      ) : null}
      {!paidReady ? (
        <p className="text-xs text-(--text-muted)">
          برای دریافت هر خروجی، ابتدا اطلاعات الزامی قرارداد را کامل کنید.
        </p>
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">
        <button
          type="button"
          onClick={() => void run('txt')}
          disabled={disabled}
          className={buttonClass}
        >
          <div className="text-sm font-bold text-(--text-primary)">فایل متنی</div>
          <div className="text-xs text-(--text-muted) mt-1">TXT پیش‌نویس با واترمارک — رایگان</div>
        </button>
        <button
          type="button"
          onClick={() => void run('pdf-draft')}
          disabled={disabled}
          className={buttonClass}
        >
          <div className="text-sm font-bold text-(--text-primary)">PDF با واترمارک</div>
          <div className="text-xs text-(--text-muted) mt-1">پیش‌نویس — رایگان</div>
          {loading === 'pdf-draft' && <div className="text-xs text-primary">در حال تولید...</div>}
        </button>
        <button
          type="button"
          onClickCapture={isPremium ? undefined : focusPurchaseTrigger}
          onClick={() => void run('pdf-clean')}
          disabled={disabled}
          className={buttonClass}
        >
          <div className="text-sm font-bold text-(--text-primary)">PDF تمیز</div>
          <div className="text-xs text-(--text-muted) mt-1">{paidDescription}</div>
          {loading === 'pdf-clean' && <div className="text-xs text-primary">در حال تولید...</div>}
        </button>
        <button
          type="button"
          onClickCapture={isPremium ? undefined : focusPurchaseTrigger}
          onClick={() => void run('docx')}
          disabled={disabled}
          className={buttonClass}
        >
          <div className="text-sm font-bold text-(--text-primary)">Word</div>
          <div className="text-xs text-(--text-muted) mt-1">{paidDescription}</div>
          {loading === 'docx' && <div className="text-xs text-primary">در حال تولید...</div>}
        </button>
      </div>
    </div>
  );
}
