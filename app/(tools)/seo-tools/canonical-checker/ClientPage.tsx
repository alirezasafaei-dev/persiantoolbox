'use client';

import { Field, SeoTool, useAnalysis } from '../SeoTool';
import { SeoFieldError } from '@/lib/seo-schema';
import { webUrl } from '@/lib/seo-url';
import { ReportRows } from '../ReportRows';
import { analyzeCanonical } from '@/lib/seo-signals';

export default function CanonicalChecker() {
  const { input, change, field, result, actions } = useAnalysis(
    { html: '', url: '' },
    ({ html, url }) => {
      if (url.trim() && !webUrl(url)) {
        throw new SeoFieldError('url', 'نشانی کامل صفحه را با https:// یا http:// بنویسید.');
      }
      return analyzeCanonical(html, url.trim());
    },
  );
  return (
    <SeoTool
      title="بررسی Canonical"
      description="فقط تگ‌های داخل head در مقایسه به حساب می‌آیند. برای بررسی خودارجاع بودن، نشانی کامل صفحه را وارد کنید."
      submit="بررسی"
      actions={actions}
      output={
        result ? (
          <>
            <div>تعداد canonical: {result.canonicals.length}</div>
            {result.missing ? <p>نشانی canonical در head یافت نشد.</p> : null}
            {result.multiple ? (
              <p>
                {result.conflicting ? 'نشانی‌های متعارض وجود دارد.' : 'تگ canonical تکراری است.'}{' '}
                نتیجهٔ خودارجاع مشخص نیست.
              </p>
            ) : null}
            {result.isRelative ? <p>نشانی نسبی دیده شد. نشانی کامل را بررسی کنید.</p> : null}
            {result.invalid.length > 0 && <p>مقدار خالی یا نامعتبر دیده شد.</p>}
            {result.selfRefMatch !== undefined && (
              <p>خودارجاع: {result.selfRefMatch ? 'بله' : 'خیر'}</p>
            )}
            <ReportRows
              label="نشانی‌های کانونی"
              entries={result.canonicals}
              render={(v) => <bdi dir="ltr">{v || 'خالی'}</bdi>}
            />
            {result.outsideHead.length > 0 && (
              <>
                <p>تگ‌های خارج از head</p>
                <ReportRows
                  label="نشانی‌های خارج از head"
                  entries={result.outsideHead}
                  render={(v) => <bdi dir="ltr">{v || 'خالی'}</bdi>}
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
        rows={7}
        value={input.html}
        onEdit={(html) => change({ ...input, html })}
      />
      <Field
        {...field('url')}
        label="آدرس URL صفحه"
        dir="ltr"
        value={input.url}
        hint="https://example.org/page"
        onEdit={(url) => change({ ...input, url })}
      />
    </SeoTool>
  );
}
