'use client';

import { Field, SeoTool, useTextAnalysis } from '../SeoTool';
import { analyzeSitemapXml } from '@/lib/seo-sitemap';
import { ReportRows } from '../ReportRows';

export default function SitemapChecker() {
  const { input, change, result, field, actions } = useTextAnalysis(analyzeSitemapXml);
  return (
    <SeoTool
      title="بررسی sitemap.xml"
      description="ساختار XML و فیلدهای اصلی نقشه را جداگانه بررسی کنید. نشانی‌ها باز نمی‌شوند و نتیجه تضمین پذیرش موتور جستجو نیست."
      submit="تحلیل"
      actions={actions}
      output={
        result ? (
          <>
            <p>XML معتبر: {result.isValidXml ? 'بله' : 'خیر'}</p>
            <p>
              ساختار اصلی نقشه:{' '}
              {result.isValidSitemap ? 'بدون ایراد در بررسی محلی' : 'نیازمند بررسی'}
            </p>
            <p>
              تعداد {result.kind === 'sitemapindex' ? 'نقشه' : 'URL'}: {result.urlCount}
            </p>
            <p>
              نشانی تکراری: {result.duplicates.length} | loc نامعتبر: {result.invalidLocs.length} |
              lastmod نامعتبر: {result.badLastmod.length}
            </p>
            {result.warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
            <ReportRows
              label="ردیف‌های نقشه سایت"
              entries={result.rows}
              render={(item) => (
                <>
                  <strong>ردیف {item.number}</strong>
                  {item.locs.map((url, i) => (
                    <p key={i} dir="ltr">
                      {url || 'خالی'}
                    </p>
                  ))}
                  {item.issues.map((issue, i) => (
                    <p key={i}>{issue}</p>
                  ))}
                </>
              )}
            />
          </>
        ) : null
      }
    >
      <Field
        {...field('xml')}
        label="محتوای sitemap.xml"
        rows={9}
        dir="ltr"
        value={input}
        onEdit={change}
      />
    </SeoTool>
  );
}
