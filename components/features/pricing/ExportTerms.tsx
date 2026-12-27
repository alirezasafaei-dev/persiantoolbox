import Link from 'next/link';
import { getCleanExportCreditCost, type ExportProduct } from '@/lib/export-products';
import { RETRY_WINDOW_MINUTES } from '@/lib/pricing/exportCredits';

export default function ExportTerms({
  product,
  draft = 'HTML',
}: {
  product: ExportProduct;
  draft?: 'HTML' | 'TXT و PDF';
}) {
  return (
    <p
      role="note"
      aria-label="شرایط دریافت فایل"
      className="rounded-lg bg-(--surface-2) px-4 py-3 text-sm leading-7 text-(--text-secondary)"
    >
      {draft} با واترمارک رایگان است. برای دریافت PDF یا Word بدون واترمارک، ورود و{' '}
      {getCleanExportCreditCost(product).toLocaleString('fa-IR')} اعتبار لازم است. تکرار خروجی همین
      ابزار تا {RETRY_WINDOW_MINUTES.toLocaleString('fa-IR')} دقیقه پس از اولین خروجی موفق هزینهٔ
      دیگری ندارد.{' '}
      <Link
        href="/terms#professional-files"
        target="_blank"
        rel="noopener noreferrer"
        className="text-primary underline"
      >
        شرایط مجوز و پیگیری پرداخت
      </Link>
    </p>
  );
}
