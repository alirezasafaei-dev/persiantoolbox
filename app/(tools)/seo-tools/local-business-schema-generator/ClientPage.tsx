'use client';

import { Field, SchemaResult, SeoTool, useAnalysis } from '../SeoTool';
import { buildLocalBusinessJsonLd } from '@/lib/seo-schema';

const labels = {
  name: 'نام کسب‌وکار',
  url: 'آدرس وبسایت',
  telephone: 'شماره تلفن',
  address: 'آدرس خیابان',
  city: 'شهر',
  region: 'استان',
  postalCode: 'کد پستی',
  openingHours: 'ساعات کاری',
};
const initial = {
  name: '',
  url: '',
  telephone: '',
  address: '',
  city: '',
  region: '',
  postalCode: '',
  openingHours: '',
};
function generate(input: typeof initial) {
  const hasAddress = [input.address, input.city, input.region, input.postalCode].some((value) =>
    value.trim(),
  );
  return buildLocalBusinessJsonLd(hasAddress ? { ...input, country: 'ایران' } : input);
}
export default function LocalBusinessSchema() {
  const { input, change, result, field, actions } = useAnalysis(initial, generate);
  return (
    <SeoTool
      title="مولد Schema کسب‌وکار محلی"
      description="فقط نام الزامی است. اطلاعات نشانی برای ایران ثبت می‌شود. بررسی قالب، تأیید هویت یا مجوز کسب‌وکار نیست."
      actions={actions}
      submit="تولید JSON-LD"
      output={result ? <SchemaResult data={result} /> : null}
    >
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        {(Object.keys(labels) as Array<keyof typeof labels>).map((key) => (
          <Field
            key={key}
            {...field(key)}
            label={labels[key]}
            value={input[key]}
            dir={['url', 'telephone', 'postalCode', 'openingHours'].includes(key) ? 'ltr' : 'auto'}
            numeric={key === 'postalCode'}
            onEdit={(v) => change({ ...input, [key]: v })}
          />
        ))}
      </div>
      <p className="text-sm leading-7 text-(--text-muted)">
        برای ساعات کاری، زمان ۲۴ ساعته مانند <bdi>09:00-18:00</bdi> یا همراه با روزها مانند{' '}
        <bdi>Sa-We 09:00-18:00</bdi> وارد کنید. کد پستی ۱۰ رقم دارد.
      </p>
    </SeoTool>
  );
}
