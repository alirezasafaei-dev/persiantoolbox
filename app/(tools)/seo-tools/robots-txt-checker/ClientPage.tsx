'use client';

import { Field, SeoTool, useAnalysis } from '../SeoTool';
import { analyzeRobotsTxt } from '@/lib/seo-robots';

export default function RobotsTxtChecker() {
  const { input, change, field, actions, result } = useAnalysis(
    { file: '', path: '', agent: '*' },
    ({ file, path, agent }) => analyzeRobotsTxt(file, path, agent),
  );
  return (
    <SeoTool
      title="بررسی robots.txt"
      description="برای آزمایش دسترسی خزنده، یک مسیر و نام ربات وارد کنید. نام * برای گروه عمومی است. این بررسی فقط روی متن واردشده انجام می‌شود."
      submit="تحلیل"
      actions={actions}
      output={
        result ? (
          <>
            <h2 className="text-lg font-semibold">
              {
                { allow: 'دسترسی مجاز', disallow: 'دسترسی مسدود', unknown: 'دسترسی نامشخص' }[
                  result.decision
                ]
              }
            </h2>
            {result.rule ? (
              <p>
                دستور مؤثر <bdi dir="ltr">{result.rule}</bdi>
              </p>
            ) : null}
            {!result.rule && result.decision === 'allow' ? (
              <p>هیچ محدودیتی از گروه انتخاب‌شده با این مسیر منطبق نشد.</p>
            ) : null}
            <p>
              User-agent: {result.hasUserAgent ? 'دارد' : 'ندارد'} | گروه‌های انتخاب‌شده:{' '}
              {result.groupCount} | Allow: {result.allows.length} | Disallow:{' '}
              {result.disallows.length}
            </p>
            <p>تعداد نقشه‌های سایت: {result.sitemaps.length}</p>
            <ul className="list-disc pr-5">
              {result.sitemaps.map((v, i) => (
                <li key={i} dir="ltr">
                  {v || 'خالی'}
                </li>
              ))}
            </ul>
            {[...result.issues, ...result.recommendations].map((v, i) => (
              <p key={i}>{v}</p>
            ))}
          </>
        ) : null
      }
    >
      <Field
        {...field('file')}
        label="محتوای robots.txt"
        value={input.file}
        rows={8}
        dir="ltr"
        onEdit={(file) => change({ ...input, file })}
      />
      <Field
        {...field('path')}
        label="مسیر آزمایشی"
        value={input.path}
        hint="/public/news"
        dir="ltr"
        onEdit={(path) => change({ ...input, path })}
      />
      <Field
        {...field('agent')}
        label="نام ربات"
        value={input.agent}
        hint="Googlebot"
        dir="ltr"
        onEdit={(agent) => change({ ...input, agent })}
      />
    </SeoTool>
  );
}
