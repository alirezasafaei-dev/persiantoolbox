'use client';

import { Field, SeoTool, useTextAnalysis } from '../SeoTool';
import { analyzeOpenGraph } from '@/lib/seo-signals';
import { ReportRows } from '../ReportRows';

export default function OpenGraphChecker() {
  const { input, change, result, actions, field } = useTextAnalysis(analyzeOpenGraph);
  return (
    <SeoTool
      title="بررسی Open Graph"
      description="تگ‌های head را بررسی کنید. برای تصویر و نشانی صفحه، URL کامل لازم است. تصاویر دریافت نمی‌شوند و ابعاد و نمایش نهایی قابل تأیید نیست."
      submit="بررسی تگ‌ها"
      actions={actions}
      output={
        result ? (
          <>
            <h2 className="font-semibold">ویژگی‌های اصلی</h2>
            <div dir="ltr" className="flex flex-wrap gap-x-5 gap-y-2">
              {['og:title', 'og:type', 'og:url', 'og:image'].map((key) => (
                <span key={key}>
                  {key}: {result.missingRequired.includes(key) ? 'ناقص' : '✓'}
                </span>
              ))}
            </div>
            {result.missingRequired.length > 0 && (
              <p>
                مقادیر لازم غایب یا نامعتبرند <bdi>{result.missingRequired.join(', ')}</bdi>
              </p>
            )}
            {result.empty.length > 0 && (
              <p>
                مقدار خالی <bdi>{result.empty.join(', ')}</bdi>
              </p>
            )}
            {result.duplicates.length > 0 && (
              <p>
                تگ تکراری <bdi>{result.duplicates.join(', ')}</bdi>. چند تصویر مجاز است. ترتیب آن‌ها
                را بررسی کنید.
              </p>
            )}
            {result.invalid.length > 0 && (
              <p>
                صفت یا نشانی نامعتبر، یا نوع کارت ناشناخته در این ابزار{' '}
                <bdi>{result.invalid.join(', ')}</bdi>
              </p>
            )}
            <p>
              og:description: {result.hasOgDesc ? '✓' : 'ندارد'} | twitter:title:{' '}
              {result.hasTwitterTitle ? '✓' : 'ندارد'}
            </p>
            <ReportRows
              label="تگ‌های شبکه‌های اجتماعی"
              entries={result.tags}
              render={(v) => (
                <>
                  <bdi dir="ltr">{v.property ?? v.name}</bdi> · <bdi>{v.content || 'خالی'}</bdi>
                </>
              )}
            />
            {result.outsideHead.length > 0 && (
              <>
                <h3>خارج از head</h3>
                <ReportRows
                  label="تگ‌های خارج از head"
                  entries={result.outsideHead}
                  render={(v) => (
                    <>
                      <bdi>{v.property ?? v.name}</bdi> · <bdi>{v.content || 'خالی'}</bdi>
                    </>
                  )}
                />
              </>
            )}
          </>
        ) : null
      }
    >
      <Field
        {...field('html')}
        label="کد HTML صفحه"
        dir="ltr"
        rows={8}
        value={input}
        onEdit={change}
      />
    </SeoTool>
  );
}
