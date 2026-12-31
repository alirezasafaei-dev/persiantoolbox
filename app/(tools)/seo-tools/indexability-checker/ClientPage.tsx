'use client';

import { Field, SeoTool, useAnalysis } from '../SeoTool';
import { analyzeIndexability } from '@/lib/seo-signals';

export default function IndexabilityChecker() {
  const { input, change, result, field, actions } = useAnalysis(
    { html: '', status: '', robots: '' },
    ({ html, status, robots }) => analyzeIndexability(html, status, robots),
  );
  return (
    <SeoTool
      title="بررسی ایندکس‌پذیری صفحه"
      description="این تحلیل محلی فقط نشانه‌های واردشده برای ربات گوگل را می‌سنجد. نتیجه، ایندکس شدن صفحه را تضمین نمی‌کند. هر هدر X-Robots-Tag را در یک خط بنویسید."
      submit="بررسی"
      actions={actions}
      output={
        result ? (
          <>
            <h2 className="text-lg font-semibold">وضعیت: {result.status}</h2>
            <ul className="list-disc pr-5">
              {result.reasons.map((v) => (
                <li key={v}>{v}</li>
              ))}
            </ul>
          </>
        ) : null
      }
    >
      <Field
        {...field('html')}
        label="کد HTML صفحه"
        rows={6}
        dir="ltr"
        value={input.html}
        onEdit={(html) => change({ ...input, html })}
      />
      <Field
        {...field('status')}
        label="کد وضعیت HTTP"
        hint="مثلاً ۲۰۰ یا ۴۰۴"
        numeric
        dir="ltr"
        value={input.status}
        onEdit={(status) => change({ ...input, status })}
      />
      <Field
        {...field('robots')}
        label="هدر X-Robots-Tag"
        hint="googlebot: noindex"
        rows={2}
        dir="ltr"
        value={input.robots}
        onEdit={(robots) => change({ ...input, robots })}
      />
    </SeoTool>
  );
}
