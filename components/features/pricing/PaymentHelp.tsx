import Link from 'next/link';

export default function PaymentHelp() {
  return (
    <>
      اگر مبلغ کسر شد یا وضعیت پرداخت نامشخص بود، دوباره پرداخت نکنید. وضعیت و رسید را در{' '}
      <Link href="/account#payment-history" className="text-primary underline">
        تاریخچهٔ پرداخت‌ها
      </Link>{' '}
      بررسی کنید. برای پیگیری پرداخت، اختلاف در اعتبار یا درخواست بازگشت وجه از{' '}
      <Link href="/support" className="text-primary underline">
        پشتیبانی
      </Link>{' '}
      کمک بگیرید. رمز و اطلاعات کارت را ارسال نکنید.
    </>
  );
}
