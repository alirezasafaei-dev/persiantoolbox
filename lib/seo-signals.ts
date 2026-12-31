import {
  type HtmlElement,
  htmlElements,
  attribute,
  elementText,
  inDocumentHead,
} from '@/lib/seo-markup';
import { documentKey, isRelativeReference, webUrl } from '@/lib/seo-url';
import { toEnglishDigits } from '@/shared/utils/numbers/number';

export function parseHeadingsFromHtml(html: string): { tag: string; text: string }[] {
  return htmlElements(html, ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']).map((heading) => ({
    tag: heading.tagName.toUpperCase(),
    text: elementText(heading).trim().replace(/\s+/g, ' '),
  }));
}

export type HeadingReport = {
  headings: { tag: string; text: string }[];
  counts: Record<string, number>;
  missingH1: boolean;
  multipleH1: boolean;
  skippedLevels: string[];
  orderIssues: string[];
  emptyHeadings: number[];
};

export function analyzeHeadingStructure(html: string): HeadingReport {
  const headings = parseHeadingsFromHtml(html);
  const counts: Record<string, number> = { H1: 0, H2: 0, H3: 0, H4: 0, H5: 0, H6: 0 };
  headings.forEach((h) => {
    counts[h.tag] = (counts[h.tag] ?? 0) + 1;
  });

  const missingH1 = (counts['H1'] ?? 0) === 0;
  const multipleH1 = (counts['H1'] ?? 0) > 1;

  const skippedLevels = new Set<string>();
  const orderIssues: string[] = [];
  const emptyHeadings: number[] = [];
  let previous = 0;
  headings.forEach(({ tag, text }, index) => {
    if (!text) {
      emptyHeadings.push(index + 1);
    }
    const level = Number(tag.slice(1));
    if (level > previous + 1) {
      orderIssues.push(
        `در تیتر ${index + 1} از ${previous ? `H${previous}` : 'ابتدای صفحه'} به ${tag} پرش شده است.`,
      );
      for (let i = previous + 1; i < level; i++) {
        skippedLevels.add(`H${i}`);
      }
    }
    previous = level;
  });
  return {
    headings,
    counts,
    missingH1,
    multipleH1,
    skippedLevels: [...skippedLevels],
    orderIssues,
    emptyHeadings,
  };
}

function documentBase(elements: HtmlElement[], page?: URL) {
  const first = elements.find((el) => el.tagName === 'base' && attribute(el, 'href') !== undefined);
  return first ? (webUrl(attribute(first, 'href') ?? '', page) ?? page) : page;
}

function canonicalReport(elements: HtmlElement[], pageUrl?: string) {
  const page = webUrl(pageUrl ?? '');
  const base = documentBase(elements, page);
  const canonicals: string[] = [];
  const outsideHead: string[] = [];
  for (const link of elements) {
    if (
      link.tagName !== 'link' ||
      !attribute(link, 'rel')?.toLowerCase().split(/\s+/).includes('canonical')
    ) {
      continue;
    }
    (inDocumentHead(link) ? canonicals : outsideHead).push(attribute(link, 'href')?.trim() ?? '');
  }
  const isRelative = canonicals.some((v) => v && isRelativeReference(v));
  const resolved = canonicals.map((v) => webUrl(v, base));
  const multiple = canonicals.length > 1;
  const distinct = new Set(canonicals.map((v, i) => resolved[i]?.href ?? v).filter(Boolean));
  const target = resolved[0];
  const invalid = canonicals.filter(
    (v, i) =>
      !resolved[i] && (!isRelativeReference(v) || !webUrl(v, new URL('https://example.invalid/'))),
  );
  return {
    canonicals,
    outsideHead,
    invalid,
    missing: !canonicals.some(Boolean),
    multiple,
    isRelative,
    conflicting: distinct.size > 1,
    selfRefMatch: page && target && !multiple ? target.href === page.href : undefined,
  };
}

export type CanonicalReport = ReturnType<typeof canonicalReport>;
export function analyzeCanonical(html: string, pageUrl?: string) {
  return canonicalReport(htmlElements(html, ['base', 'link']), pageUrl);
}
export function extractCanonicalFromHtml(html: string) {
  return analyzeCanonical(html).canonicals.filter(Boolean);
}

export type OgTag = { property?: string | undefined; name?: string | undefined; content: string };
function socialTags(elements: HtmlElement[]): OgTag[] {
  const tags: OgTag[] = [];
  for (const el of elements) {
    const property = attribute(el, 'property')?.trim().toLowerCase();
    const name = attribute(el, 'name')?.trim().toLowerCase();
    const content = attribute(el, 'content')?.trim() ?? '';
    if (property && /^(og|twitter):/.test(property)) {
      tags.push({ property, content });
    }
    if (name && name !== property && /^(og|twitter):/.test(name)) {
      tags.push({ name, content });
    }
  }
  return tags;
}
export function extractOgTags(html: string) {
  return socialTags(htmlElements(html, ['meta']).filter(inDocumentHead));
}
const required = ['og:title', 'og:type', 'og:image', 'og:url'];
const recognizedCards = ['summary', 'summary_large_image', 'app', 'player'];
export function analyzeOpenGraph(html: string) {
  const elements = htmlElements(html, ['meta']);
  const tags = socialTags(elements.filter(inDocumentHead));
  const outsideHead = socialTags(elements.filter((m) => !inDocumentHead(m)));
  const seen = new Set<string>(),
    present = new Set<string>();
  const empty = new Set<string>(),
    invalid = new Set<string>(),
    duplicates = new Set<string>();
  for (const { property, name, content } of tags) {
    const key = property ?? name ?? '';
    if (seen.has(key)) {
      duplicates.add(key);
    }
    seen.add(key);
    if (!content) {
      empty.add(key);
    } else if (name?.startsWith('og:')) {
      invalid.add(key);
    } else if (
      ([
        'og:image',
        'og:image:url',
        'og:image:secure_url',
        'og:url',
        'twitter:image',
        'twitter:image:src',
      ].includes(key) &&
        !webUrl(content)) ||
      (key === 'twitter:card' && !recognizedCards.includes(content.toLowerCase()))
    ) {
      invalid.add(key);
    } else {
      present.add(key);
    }
  }
  return {
    tags,
    outsideHead,
    hasOgTitle: present.has('og:title'),
    hasOgDesc: present.has('og:description'),
    hasOgImage: present.has('og:image'),
    hasOgUrl: present.has('og:url'),
    hasTwitterTitle: present.has('twitter:title'),
    hasTwitterDesc: present.has('twitter:description'),
    hasTwitterImage: present.has('twitter:image'),
    missingRequired: required.filter((k) => !present.has(k)),
    duplicates: [...duplicates],
    empty: [...empty],
    invalid: [...invalid],
  };
}
export type OgReport = ReturnType<typeof analyzeOpenGraph>;

function robotsDirectives(header: string) {
  const values: string[] = [];
  for (const line of header.toLowerCase().split(/[\r\n]+/)) {
    let scoped = line.trim().replace(/^x-robots-tag\s*:\s*/, '');
    const prefix = /^([\w-]+)\s*:\s*/.exec(scoped);
    if (
      prefix &&
      !['max-snippet', 'max-video-preview', 'max-image-preview', 'unavailable_after'].includes(
        prefix[1] ?? '',
      )
    ) {
      if (prefix[1] !== 'googlebot') {
        continue;
      }
      scoped = scoped.slice(prefix[0].length);
    }
    values.push(scoped);
  }
  return values;
}

export function parseHttpStatus(value: string) {
  const numeric = toEnglishDigits(value.trim());
  return /^[1-5]\d{2}$/.test(numeric) ? Number(numeric) : undefined;
}

export type IndexabilityReport = {
  status: 'قابل ایندکس' | 'احتمالاً مشکل دارد' | 'غیرقابل ایندکس' | 'نامشخص';
  reasons: string[];
  metaRobots: string[];
  hasNoindex: boolean;
  hasNofollow: boolean;
  canonical: CanonicalReport;
};
export function analyzeIndexability(
  html: string,
  httpStatus = '',
  xRobots = '',
): IndexabilityReport {
  const elements = htmlElements(html, ['meta', 'base', 'link']);
  const metaRobots = elements
    .filter(
      (el) =>
        el.tagName === 'meta' &&
        ['robots', 'googlebot'].includes(attribute(el, 'name')?.toLowerCase().trim() ?? ''),
    )
    .map((el) => (attribute(el, 'content') ?? '').toLowerCase());
  const directives = new Set(
    [...metaRobots, ...robotsDirectives(xRobots)].flatMap((s) => s.split(/[,\s]+/)),
  );
  const hasNoindex = directives.has('noindex') || directives.has('none');
  const hasNofollow = directives.has('nofollow') || directives.has('none');
  const canonical = canonicalReport(elements);
  const code = parseHttpStatus(httpStatus);
  const reasons: string[] = [];
  let status: IndexabilityReport['status'] = 'قابل ایندکس';
  if (code === undefined) {
    status = 'نامشخص';
    reasons.push('یک کد سه‌رقمی HTTP بین ۱۰۰ و ۵۹۹ وارد کنید.');
  } else if (code !== 200) {
    status = code >= 400 && code < 500 && code !== 429 ? 'غیرقابل ایندکس' : 'نامشخص';
    reasons.push(`وضعیت HTTP ${code} است. پاسخ موفق ۲۰۰ برای صفحهٔ نهایی تأیید نشده است.`);
  }
  if (hasNoindex) {
    status = 'غیرقابل ایندکس';
    reasons.push('دستور noindex یا none برای ربات گوگل دیده شد.');
  }
  if (canonical.missing) {
    reasons.push('نشانی canonical در head پیدا نشد.');
  }
  if (canonical.multiple) {
    reasons.push(
      canonical.conflicting ? 'نشانی‌های canonical متعارض هستند.' : 'چند تگ canonical وجود دارد.',
    );
  }
  if (canonical.isRelative) {
    reasons.push('نشانی canonical نسبی است.');
  }
  if (canonical.invalid.length) {
    reasons.push('نشانی canonical خالی یا نامعتبر است.');
  }
  if (canonical.outsideHead.length) {
    reasons.push('تگ canonical خارج از head دیده شد.');
  }
  if (status === 'قابل ایندکس' && reasons.length) {
    status = 'احتمالاً مشکل دارد';
  }
  if (!reasons.length) {
    reasons.push('در داده‌های واردشده مانع صریح ایندکس دیده نشد.');
  }
  if (hasNofollow) {
    reasons.push('دستور nofollow به دنبال کردن پیوندها مربوط است.');
  }
  return { status, reasons, hasNoindex, hasNofollow, metaRobots, canonical };
}

export type RedirectHop = { url: string; status: number };
const redirects = new Set([301, 302, 303, 307, 308]);
export function analyzeRedirectChain(hops: RedirectHop[]) {
  const recommendations: string[] = [];
  const seen = new Set<string>(),
    schemes = new Set<string>();
  let loop = false,
    redirectCount = 0;
  for (const [i, hop] of hops.entries()) {
    const url = webUrl(hop.url);
    if (!url) {
      recommendations.push(`نشانی ردیف ${i + 1} نامعتبر است.`);
    } else {
      const key = documentKey(url);
      if (seen.has(key)) {
        loop = true;
      }
      seen.add(key);
      schemes.add(url.protocol);
    }
    if (!parseHttpStatus(String(hop.status))) {
      recommendations.push(`کد وضعیت ردیف ${i + 1} نامعتبر است.`);
    } else if (redirects.has(hop.status)) {
      if (i + 1 < hops.length) {
        redirectCount++;
      } else {
        recommendations.push('مقصد تغییرمسیر آخر و پاسخ آن مشخص نیست.');
      }
    } else if (i + 1 < hops.length) {
      recommendations.push(`پاسخ ردیف ${i + 1} تغییرمسیر نیست. ادامهٔ زنجیره را بررسی کنید.`);
    }
  }
  if (!hops.length) {
    recommendations.push('نشانی و وضعیت هر پاسخ را وارد کنید.');
  }
  if (loop) {
    recommendations.push('حلقه در زنجیره شناسایی شد. یک نشانی تکرار شده است.');
  }
  const finalStatus = hops.at(-1)?.status ?? 0;
  const hasErrorFinal = finalStatus >= 400 && finalStatus <= 599;
  if (hasErrorFinal) {
    recommendations.push(`پاسخ نهایی خطای HTTP ${finalStatus} است.`);
  } else if (
    finalStatus > 0 &&
    (finalStatus < 200 || finalStatus >= 300) &&
    !redirects.has(finalStatus)
  ) {
    recommendations.push('موفقیت پاسخ نهایی مشخص نیست.');
  }
  const complete = !recommendations.length;
  const tooManyHops = redirectCount >= 3,
    mixedProtocol = schemes.size > 1;
  if (tooManyHops) {
    recommendations.push('برای کوتاه‌تر شدن مسیر، پرش‌های غیرضروری را بررسی کنید.');
  }
  if (mixedProtocol) {
    recommendations.push('در این مسیر از هر دو پروتکل HTTP و HTTPS استفاده شده است.');
  }
  if (!recommendations.length) {
    recommendations.push('زنجیرهٔ واردشده با یک پاسخ موفق پایان می‌یابد.');
  }
  return {
    hops,
    finalStatus,
    loop,
    complete,
    redirectCount,
    hasErrorFinal,
    mixedProtocol,
    tooManyHops,
    recommendations,
  };
}
export type RedirectReport = ReturnType<typeof analyzeRedirectChain>;

export type LinkInfo = {
  href: string;
  text: string;
  issue?: string;
  type: 'internal' | 'external' | 'hash' | 'mailto' | 'tel' | 'empty' | 'javascript' | 'other';
};

function classify(
  href: string,
  page: URL | undefined,
  base: URL | undefined,
  targets: Set<string>,
): Omit<LinkInfo, 'text'> {
  if (!href) {
    return { href, type: 'empty', issue: 'مقصد خالی است.' };
  }
  if (/^mailto:/i.test(href)) {
    const recipients = href.slice(7).split('?', 1)[0];
    const valid = recipients?.split(',').every((r) => /^[^\s@]+@[^\s@]+$/.test(r));
    return valid
      ? { href, type: 'mailto' }
      : { href, type: 'mailto', issue: 'ایمیل خالی یا نامعتبر است.' };
  }
  if (/^tel:/i.test(href)) {
    const valid =
      /^\+?[\d().-]+(?:;ext=\d+)?$/i.test(toEnglishDigits(href.slice(4))) &&
      /\d/.test(toEnglishDigits(href.split(';', 1)[0] ?? ''));
    return valid
      ? { href, type: 'tel' }
      : { href, type: 'tel', issue: 'تلفن خالی یا نامعتبر است.' };
  }
  if (/^javascript:/i.test(href)) {
    return { href, type: 'javascript', issue: 'این پیوند کد است و اجرا نمی‌شود.' };
  }
  const target = webUrl(href, base ?? new URL('https://example.invalid/'));
  if (!target) {
    return { href, type: 'other', issue: 'نشانی نامعتبر است یا پروتکل پشتیبانی نمی‌شود.' };
  }
  const relative = isRelativeReference(href) && !href.startsWith('//');
  const sameDocument = page
    ? documentKey(target) === documentKey(page)
    : !base && href.startsWith('#');
  let type: LinkInfo['type'] = 'other';
  if (href.startsWith('#') && sameDocument) {
    type = 'hash';
  } else if (page) {
    type = target.host === page.host ? 'internal' : 'external';
  } else if (relative && !base) {
    type = 'internal';
  }
  if (sameDocument && href.includes('#')) {
    let id: string;
    try {
      id = decodeURIComponent(target.hash.slice(1));
    } catch {
      return { type, href, issue: 'شناسه نامعتبر است.' };
    }
    if (!id) {
      return { type, href, issue: 'شناسه خالی است.' };
    }
    if (!targets.has(id) && id.toLowerCase() !== 'top') {
      return { type, href, issue: 'مقصد در این صفحه پیدا نشد.' };
    }
  }
  return { type, href };
}

export function extractAndClassifyLinks(html: string, pageUrl?: string): LinkInfo[] {
  const elements = htmlElements(html);
  // The older helper also accepted a bare hostname for absolute links.
  const page = pageUrl
    ? (webUrl(pageUrl) ??
      (/^[\w.-]+(?::\d+)?$/.test(pageUrl) ? webUrl(`https://${pageUrl}`) : undefined))
    : undefined;
  const base = documentBase(elements, page);
  const targets = new Set<string>();
  for (const el of elements) {
    const id = attribute(el, 'id');
    if (id) {
      targets.add(id);
    }
    const name = el.tagName === 'a' && attribute(el, 'name');
    if (name) {
      targets.add(name);
    }
  }
  return elements
    .filter(
      (el) => el.tagName === 'a' && (attribute(el, 'href') !== undefined || !attribute(el, 'name')),
    )
    .map((el) => ({
      ...classify(attribute(el, 'href')?.trim() ?? '', page, base, targets),
      text: elementText(el).trim().slice(0, 60),
    }));
}
