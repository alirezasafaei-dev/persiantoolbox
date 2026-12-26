'use client';

import { useRef, useState } from 'react';
import { useExportToken } from '@/shared/hooks/useExportToken';
import { useExportFunnel } from '@/shared/analytics/useExportFunnel';
import type { ExportProduct } from '@/lib/export-products';

type Download = (html: string, filename: string) => Promise<void>;

export function useContractDownload({
  product,
  filename,
  html,
  premium,
  accepted,
  validate,
  setErrors,
  pdf,
  docx,
}: {
  product: ExportProduct;
  filename: string;
  html: string;
  premium: boolean;
  accepted: boolean;
  validate: () => string[];
  setErrors: (errors: string[]) => void;
  pdf: Download;
  docx: Download;
}) {
  const { requestToken, confirmExport, cancelReservation, error, reset } = useExportToken();
  const funnel = useExportFunnel(product, product, premium);
  const pending = useRef(false);
  const [isExporting, setExporting] = useState(false);
  const [notice, setNotice] = useState('');

  async function download(format: 'pdf' | 'docx') {
    if (pending.current || !premium || !accepted || !html) {
      return;
    }
    const errors = validate();
    setErrors(errors);
    if (errors.length) {
      return;
    }
    pending.current = true;
    setExporting(true);
    setNotice('');
    try {
      funnel.trackExportClick(format);
      const permit = await requestToken(product);
      if (!permit) {
        funnel.trackTokenIssued(format, 'error');
        setErrors(['خطا در دریافت توکن خروجی. فایل دانلود نشد.']);
        return;
      }
      funnel.trackTokenIssued(format, 'success');
      const id = permit.reservationId;
      try {
        await (format === 'pdf' ? pdf : docx)(html, `${filename}.${format}`);
      } catch {
        if (id && (await cancelReservation(id))) {
          funnel.trackExportCancel(format);
        }
        setErrors([
          'خطا در دانلود فایل. برای دریافت دوباره، تنظیمات مرورگر و اتصال را بررسی کنید.',
        ]);
        return;
      }
      // A file has been handed to the browser. Do not cancel its reservation
      // if the confirmation response is lost or the server cannot confirm.
      if (id) {
        if (!(await confirmExport(id))) {
          return;
        }
        funnel.trackExportConfirm(format);
      }
      setNotice(id ? 'دانلود شروع و مصرف اعتبار ثبت شد.' : 'دانلود مجدد بدون کسر اعتبار شروع شد.');
    } finally {
      setExporting(false);
      pending.current = false;
    }
  }

  return {
    isExporting,
    notice,
    exportError: error,
    resetDownload: () => {
      setNotice('');
      reset();
    },
    handleExportPdf: () => download('pdf'),
    handleExportDocx: () => download('docx'),
    trackExportClick: funnel.trackExportClick,
    trackUpgradeView: funnel.trackUpgradeView,
  };
}
