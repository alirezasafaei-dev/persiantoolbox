'use client';

import { Field, SeoTool, secondary, useAnalysis } from '../SeoTool';
import { analyzeRedirectChain, parseHttpStatus } from '@/lib/seo-signals';
import { SeoFieldError } from '@/lib/seo-schema';
import { webUrl } from '@/lib/seo-url';

const initial = [
  { url: '', status: '301' },
  { url: '', status: '200' },
];
export default function RedirectChecker() {
  const { input, change, actions, result, field } = useAnalysis(initial, (rows) =>
    analyzeRedirectChain(
      rows.map((row, i) => {
        const url = row.url.trim(),
          status = parseHttpStatus(row.status);
        if (!webUrl(url)) {
          throw new SeoFieldError(`url-${i}`, `نشانی کامل مرحله ${i + 1} را وارد کنید.`);
        }
        if (!status) {
          throw new SeoFieldError(
            `status-${i}`,
            `کد HTTP مرحله ${i + 1} باید سه رقم بین ۱۰۰ تا ۵۹۹ باشد.`,
          );
        }
        return { url, status };
      }),
    ),
  );
  const edit = (index: number, key: 'url' | 'status', value: string) =>
    change(input.map((item, i) => (index === i ? { ...item, [key]: value } : item)));
  return (
    <SeoTool
      title="تحلیل زنجیرهٔ تغییرمسیر"
      description="نشانی و پاسخ هر مرحله را به ترتیب وارد کنید. هر انتقال ثبت‌شده بین دو ردیف، یک پرش محسوب می‌شود. درخواستی به نشانی‌ها ارسال نمی‌شود."
      submit="تحلیل زنجیره"
      actions={actions}
      output={
        result ? (
          <>
            <div>تعداد پرش: {result.redirectCount}</div>
            <div>آخرین وضعیت ثبت‌شده: {result.finalStatus}</div>
            <div>تعداد پاسخ‌ها: {result.hops.length}</div>
            <div>پایان موفق: {result.complete ? 'بله' : 'تأیید نشد'}</div>
            <div>استفاده از هر دو پروتکل HTTP و HTTPS: {result.mixedProtocol ? 'بله' : 'خیر'}</div>
            <ul className="list-disc pr-5">
              {result.recommendations.map((v) => (
                <li key={v}>{v}</li>
              ))}
            </ul>
          </>
        ) : null
      }
    >
      {input.map((row, i) => (
        <div
          key={i}
          className="grid min-w-0 items-end gap-2 border-b border-(--border-light) pb-3 sm:grid-cols-[minmax(0,1fr)_9rem_auto]"
        >
          <Field
            {...field(`url-${i}`)}
            dir="ltr"
            label={`آدرس URL مرحله ${i + 1}`}
            value={row.url}
            hint="https://example.com/"
            onEdit={(v) => edit(i, 'url', v)}
          />
          <Field
            {...field(`status-${i}`)}
            numeric
            dir="ltr"
            label={`کد وضعیت مرحله ${i + 1}`}
            value={row.status}
            onEdit={(v) => edit(i, 'status', v)}
          />
          {input.length > 1 && (
            <button
              type="button"
              className={secondary}
              onClick={() => change(input.filter((_, j) => j !== i))}
            >
              حذف ردیف {i + 1}
            </button>
          )}
        </div>
      ))}
      <button
        type="button"
        className={secondary}
        onClick={() => change([...input, { url: '', status: '' }])}
      >
        + ردیف
      </button>
    </SeoTool>
  );
}
