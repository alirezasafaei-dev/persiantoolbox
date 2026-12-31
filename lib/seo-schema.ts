import { toEnglishDigits } from '@/shared/utils/numbers/number';
import { webUrl } from './seo-url';

export class SeoFieldError extends Error {
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
  }
}

export function serializeJsonLd(data: object) {
  // Safe inside a JSON-LD script tag, even when a value includes a closing tag.
  return JSON.stringify(data, null, 2).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e');
}

export function buildFaqJsonLd(items: { q: string; a: string }[]): object {
  if (!items.length) {
    throw new SeoFieldError('q-0', 'دست‌کم یک سوال و پاسخ وارد کنید.');
  }
  items.forEach(({ q, a }, i) => {
    if (!q.trim()) {
      throw new SeoFieldError(`q-${i}`, `متن سوال ${i + 1} را وارد کنید یا این ردیف را حذف کنید.`);
    }
    if (!a.trim()) {
      throw new SeoFieldError(`a-${i}`, `پاسخ سوال ${i + 1} را وارد کنید.`);
    }
  });
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((it) => ({
      '@type': 'Question',
      name: it.q.trim(),
      acceptedAnswer: {
        '@type': 'Answer',
        text: it.a.trim(),
      },
    })),
  };
}

export function buildHowToJsonLd(title: string, description: string, steps: string[]): object {
  if (!title.trim()) {
    throw new SeoFieldError('title', 'عنوان راهنما را بنویسید.');
  }
  const empty = steps.findIndex((s) => !s.trim());
  if (steps.length < 2 || empty !== -1) {
    throw new SeoFieldError(
      `step-${empty !== -1 ? empty : steps.length}`,
      'حداقل دو مرحله لازم است. همهٔ مراحل را تکمیل کنید یا مرحلهٔ اضافه را حذف کنید.',
    );
  }
  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: title.trim(),
    ...(description.trim() ? { description: description.trim() } : {}),
    step: steps.map((s, i) => ({
      '@type': 'HowToStep',
      position: i + 1,
      text: s.trim(),
    })),
  };
}

export type LocalBusinessSchemaInput = {
  name: string;
  url?: string;
  telephone?: string;
  address?: string;
  city?: string;
  region?: string;
  postalCode?: string;
  country?: string;
  openingHours?: string;
};

type PostalAddressJsonLd = {
  '@type': 'PostalAddress';
  streetAddress?: string;
  addressLocality?: string;
  addressRegion?: string;
  postalCode?: string;
  addressCountry?: string;
};

type LocalBusinessJsonLd = {
  '@context': 'https://schema.org';
  '@type': 'LocalBusiness';
  name: string;
  url?: string;
  telephone?: string;
  address?: PostalAddressJsonLd;
  openingHours?: string;
};

const day = '(?:Mo|Tu|We|Th|Fr|Sa|Su)';
const days = new RegExp(`^${day}(?:[,-]${day})*$`);
const timeRange = /^(?:[01]\d|2[0-3]):[0-5]\d-(?:[01]\d|2[0-3]):[0-5]\d$/;
function validHours(value: string) {
  const [first, second, ...rest] = value.split(' ');
  if (!first || rest.length) {
    return false;
  }
  return second !== undefined
    ? days.test(first) && timeRange.test(second)
    : days.test(first) || timeRange.test(first);
}

function businessPhone(value: string) {
  if (value.length > 40 || !/^\+?[\d(][\d ()-]*[\d)]$/.test(value)) {
    return false;
  }
  const flat = value.replace(/\((\d+)\)/g, '$1');
  return /^\+?\d+(?:[ -]\d+)*$/.test(flat) && /^\+?\d{7,15}$/.test(flat.replace(/[ -]/g, ''));
}

export function buildLocalBusinessJsonLd(data: LocalBusinessSchemaInput): LocalBusinessJsonLd {
  const name = data.name.trim();
  const url = data.url?.trim();
  const telephone = toEnglishDigits(data.telephone?.trim() ?? '');
  const postalCode = toEnglishDigits(data.postalCode?.trim() ?? '');
  const openingHours = toEnglishDigits(data.openingHours?.trim() ?? '').replace(/\s+/g, ' ');
  if (!name) {
    throw new SeoFieldError('name', 'نام کسب‌وکار را وارد کنید.');
  }
  if (url && !webUrl(url)) {
    throw new SeoFieldError('url', 'نشانی کامل وب‌سایت را با https:// یا http:// وارد کنید.');
  }
  if (telephone && !businessPhone(telephone)) {
    throw new SeoFieldError(
      'telephone',
      'تلفن را با ۷ تا ۱۵ رقم و در صورت نیاز کد کشور وارد کنید.',
    );
  }
  if (postalCode && !/^\d{10}$/.test(postalCode)) {
    throw new SeoFieldError('postalCode', 'کد پستی ایران باید ۱۰ رقم باشد.');
  }
  if (openingHours && !validHours(openingHours)) {
    throw new SeoFieldError(
      'openingHours',
      'روزها و زمان را مانند Mo-Fr 09:00-18:00 یا 09:00-18:00 بنویسید.',
    );
  }

  const result: LocalBusinessJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name,
  };
  if (url) {
    result.url = url;
  }
  if (telephone) {
    result.telephone = telephone;
  }
  if (openingHours) {
    result.openingHours = openingHours;
  }
  const address: PostalAddressJsonLd = { '@type': 'PostalAddress' };
  if (data.address?.trim()) {
    address.streetAddress = data.address.trim();
  }
  if (data.city?.trim()) {
    address.addressLocality = data.city.trim();
  }
  if (data.region?.trim()) {
    address.addressRegion = data.region.trim();
  }
  if (data.country?.trim()) {
    address.addressCountry = data.country.trim();
  }
  if (postalCode) {
    address.postalCode = postalCode;
  }
  if (Object.keys(address).length > 1) {
    result.address = address;
  }
  return result;
}
