'use client';

import { Field, SeoTool, useAnalysis } from '../SeoTool';
import { SeoFieldError } from '@/lib/seo-schema';
import { computePersianKeywordDensity } from '@/lib/seo-content';
import { tokenizePersian } from '@/lib/persian-writing/segmentation';

export default function PersianKeywordDensityChecker() {
  const { input, change, actions, field, result } = useAnalysis(
    { text: '', keyword: '' },
    ({ text, keyword }) => {
      if (keyword.trim() && !tokenizePersian(keyword).length) {
        throw new SeoFieldError('keyword', 'عبارت هدف باید دست‌کم یک واژه داشته باشد.');
      }
      return computePersianKeywordDensity(text, keyword);
    },
  );
  return (
    <SeoTool
      title="بررسی چگالی کلمات کلیدی فارسی"
      description="واژه باید حرف داشته باشد. عدد و شکلک به‌تنهایی واژه نیستند. نیم‌فاصله واژه را جدا نمی‌کند. عبارت کامل پس از یکسان‌سازی ی و ک و حذف اعراب شمرده می‌شود."
      submit="محاسبه چگالی"
      actions={actions}
      output={
        result ? (
          <>
            <div>
              کل کلمات: {result.totalWords} | کاراکتر بدون فاصله: {result.totalChars}
            </div>
            {result.keyword ? (
              <p>
                چگالی «{result.keyword}» {result.keywordDensity}% ({result.keywordCount} بار)
              </p>
            ) : null}
            <p>
              درصد از تقسیم تعداد تکرار کامل و بدون هم‌پوشانی بر کل واژه‌ها به دست می‌آید. درصد
              مطلوب به متن بستگی دارد.
            </p>
            <div>
              واژه‌های یکتای فهرست پس از حذف واژه‌های رایج و تک‌حرفی، {result.uniqueWords} مورد
            </div>
            <ol className="list-decimal pr-5">
              {result.topTerms.map((t) => (
                <li key={t.term}>
                  {t.term} · {t.count} بار ({t.density}٪)
                </li>
              ))}
            </ol>
          </>
        ) : null
      }
    >
      <Field
        label="متن فارسی"
        {...field('text')}
        rows={7}
        value={input.text}
        onEdit={(text) => change({ ...input, text })}
      />
      <Field
        label="کلمه کلیدی هدف"
        {...field('keyword')}
        hint="اختیاری"
        value={input.keyword}
        onEdit={(keyword) => change({ ...input, keyword })}
      />
    </SeoTool>
  );
}
