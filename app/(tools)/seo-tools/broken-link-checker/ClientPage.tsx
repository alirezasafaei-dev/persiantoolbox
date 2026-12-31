'use client';

import { Field, SeoTool, useAnalysis } from '../SeoTool';
import { SeoFieldError } from '@/lib/seo-schema';
import { webUrl } from '@/lib/seo-url';
import { ReportRows } from '../ReportRows';
import { extractAndClassifyLinks, type LinkInfo } from '@/lib/seo-signals';

const labels: Record<LinkInfo['type'], string> = {
  internal: 'داخلی',
  external: 'خارجی',
  hash: 'شناسهٔ صفحه',
  tel: 'تلفن',
  mailto: 'ایمیل',
  empty: 'خالی',
  javascript: 'کد',
  other: 'نامشخص',
};
export default function BrokenLinkChecker() {
  const { input, change, field, result, actions } = useAnalysis(
    { html: '', url: '' },
    ({ html, url }) => {
      if (url.trim() && !webUrl(url)) {
        throw new SeoFieldError('url', 'نشانی کامل صفحه را با https:// یا http:// بنویسید.');
      }
      return extractAndClassifyLinks(html, url.trim());
    },
  );
  const counts = new Map<string, number>();
  for (const item of result ?? []) {
    const key = labels[item.type];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return (
    <SeoTool
      title="تحلیل لینک‌های صفحه"
      description="برای تشخیص لینک داخلی و خارجی، نشانی خود صفحه را وارد کنید. ابزار فقط HTML و شناسه‌های همین صفحه را بررسی می‌کند. هیچ درخواست HTTP برای بررسی مقصد فرستاده نمی‌شود."
      submit="استخراج و دسته‌بندی"
      actions={actions}
      output={
        result ? (
          <>
            <div>تعداد کل لینک: {result.length}</div>
            <p>{[...counts].map(([name, count]) => `${name} ${count}`).join(' · ')}</p>
            <ReportRows
              label="لینک‌ها"
              entries={result}
              render={(v) => (
                <>
                  <bdi dir="ltr" className="block font-mono">
                    {v.href || '(خالی)'}
                  </bdi>
                  <span>{labels[v.type]}</span>
                  {v.text ? <bdi> · {v.text}</bdi> : null}
                  {v.issue ? <p className="font-semibold">{v.issue}</p> : null}
                </>
              )}
            />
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
