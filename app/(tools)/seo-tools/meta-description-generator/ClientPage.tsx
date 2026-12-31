'use client';

import { Field, SeoTool, CopyText, useAnalysis } from '../SeoTool';
import { SeoFieldError } from '@/lib/seo-schema';
import { generateMetaDescriptions } from '@/lib/seo-content';
import { characterCount } from '@/lib/persian-writing/segmentation';

export default function MetaDescriptionGenerator() {
  const { input, change, actions, result, field } = useAnalysis(
    { title: '', keyword: '' },
    ({ title, keyword }) => {
      const values = generateMetaDescriptions(title, keyword);
      if (!values.length) {
        throw new SeoFieldError('title', 'موضوعی با دست‌کم یک واژه وارد کنید.');
      }
      return values;
    },
  );
  return (
    <SeoTool
      title="مولد متا دیسکریپشن فارسی"
      description="سه پیش‌نویس بر اساس موضوع شما ساخته می‌شود. طول متن به ورودی بستگی دارد. فقط توضیحی را منتشر کنید که با محتوای صفحه تطبیق دارد."
      submit="تولید پیشنهادها"
      resetLabel="پاک کردن"
      actions={actions}
      output={
        result
          ? result.map((text, i) => (
              <div
                key={i}
                className="space-y-2 border-b border-(--border-light) pb-3 last:border-0"
              >
                <p data-description dir="auto">
                  {text}
                </p>
                <div className="text-(--text-muted)">{characterCount(text)} کاراکتر</div>
                <CopyText text={text} />
              </div>
            ))
          : null
      }
    >
      <Field
        label="موضوع یا عنوان صفحه"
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
