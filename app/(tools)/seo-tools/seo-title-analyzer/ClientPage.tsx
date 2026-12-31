'use client';

import { Field, SeoTool, CopyText, useAnalysis } from '../SeoTool';
import { SeoFieldError } from '@/lib/seo-schema';
import { analyzeSeoTitle } from '@/lib/seo-content';
import { tokenizePersian } from '@/lib/persian-writing/segmentation';

export default function SeoTitleAnalyzer() {
  const { input, change, actions, result, field } = useAnalysis(
    { title: '', keyword: '' },
    ({ title, keyword }) => {
      if (!tokenizePersian(title).length) {
        throw new SeoFieldError('title', 'عنوان باید دست‌کم یک واژه داشته باشد.');
      }
      if (keyword.trim() && !tokenizePersian(keyword).length) {
        throw new SeoFieldError('keyword', 'عبارت اصلی باید دست‌کم یک واژه داشته باشد.');
      }
      return analyzeSeoTitle(title, keyword);
    },
  );
  return (
    <SeoTool
      title="تحلیل عنوان سئو"
      description="این ابزار طول عنوان، عبارت اصلی و جداکننده‌ها را برای ویرایش بررسی می‌کند. نتیجه رتبهٔ جستجو را پیش‌بینی نمی‌کند."
      submit="تحلیل"
      resetLabel="پاک کردن"
      actions={actions}
      output={
        result ? (
          <>
            <h2 className="text-lg font-semibold">امتیاز ویرایشی {result.score} از ۱۰۰</h2>
            <p>
              طول عنوان {result.length} کاراکتر (
              {{ short: 'کوتاه', good: 'متوسط', long: 'بلند' }[result.lengthStatus]})
            </p>
            {input.keyword.trim() && (
              <p>کلمه کلیدی اصلی را {result.hasPrimaryKeyword ? 'دارد' : 'ندارد'}.</p>
            )}
            <p>
              جداکنندهٔ برند {result.hasBrandSeparator ? 'دارد' : 'ندارد'}.{' '}
              {result.duplicateSeparators ? 'چند جداکننده دیده شد.' : ''}
            </p>
            <ul className="list-disc space-y-1 pr-5">
              {result.recommendations.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <details>
              <summary className="cursor-pointer py-2">روش محاسبه</summary>
              محاسبه از ۷۰ شروع می‌شود. برای طول کمتر از ۳۰ یا بیشتر از ۷۰ به ترتیب ۱۵ و ۱۰ واحد کم
              می‌شود. در بازه‌های ۳۰ تا ۳۹ و ۶۱ تا ۷۰، ۵ واحد کم می‌شود. وجود یا نبود عبارت واردشده
              ۱۰ واحد اضافه یا کم می‌کند. یک جداکننده ۵ واحد اضافه می‌کند و چند جداکننده ۸ واحد کم
              می‌کند.
            </details>
            <CopyText text={input.title} label="کپی عنوان" />
          </>
        ) : null
      }
    >
      <Field
        label="عنوان صفحه"
        {...field('title')}
        value={input.title}
        onEdit={(title) => change({ ...input, title })}
      />
      <Field
        label="کلمه کلیدی اصلی"
        {...field('keyword')}
        hint="اختیاری"
        value={input.keyword}
        onEdit={(keyword) => change({ ...input, keyword })}
      />
    </SeoTool>
  );
}
