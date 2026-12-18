'use client';

import { Card } from '@/components/ui';

type AddressSuccessCtaProps = {
  visible: boolean;
};

export default function AddressSuccessCta({ visible }: AddressSuccessCtaProps) {
  if (!visible) {
    return null;
  }

  return (
    <Card className="p-5 md:p-6 space-y-3 border border-(--border-light) bg-(--surface-1)">
      <div className="text-sm font-bold text-(--text-primary)">تبدیل گروهی آدرس دارید؟</div>
      <p className="text-xs text-(--text-muted) leading-relaxed">
        برای بررسی امکان تبدیل گروهی، نوع کاربرد و تعداد تقریبی آدرس‌ها را با تیم در میان بگذارید.
      </p>
      <div className="flex flex-wrap gap-2">
        <a href="/contact" className="btn btn-primary btn-sm">
          تماس درباره تبدیل گروهی
        </a>
        <a
          href={`mailto:alirezasafaeisystems@gmail.com?subject=${encodeURIComponent('پرس‌وجو درباره تبدیل گروهی آدرس')}`}
          className="btn btn-secondary btn-sm"
        >
          پرس‌وجو با ایمیل
        </a>
      </div>
    </Card>
  );
}
