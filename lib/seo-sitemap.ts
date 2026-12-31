import { SaxesParser } from 'saxes';
import { webUrl } from './seo-url';

const namespace = 'http://www.sitemaps.org/schemas/sitemap/0.9';
type SitemapRow = { number: number; locs: string[]; lastmod: string[]; issues: string[] };
type SitemapKind = 'urlset' | 'sitemapindex';

// Validate the calendar as well as the shape. Date.parse normalizes some nonexistent days.
function validLastmod(value: string) {
  const date =
    /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00)))?$/.exec(
      value,
    );
  if (!date || date[1] === '0000') {
    return false;
  }
  const day = value.slice(0, 10);
  return new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;
}

function parseSitemap(xml: string) {
  const parser = new SaxesParser({ xmlns: true });
  const rows: SitemapRow[] = [];
  const warnings = new Set<string>();
  let isValidXml = true,
    kind: SitemapKind | undefined,
    rootNamespace = '',
    depth = 0;
  let row: SitemapRow | undefined;
  let field: 'loc' | 'lastmod' | 'priority' | 'changefreq' | undefined;
  const order = ['loc', 'lastmod', 'changefreq', 'priority'];
  const fields = new Set<string>();
  let lastPosition = -1;
  let text = '';
  parser.on('error', () => {
    isValidXml = false;
  });
  parser.on('doctype', () => {
    warnings.add('در این بررسی محلی از DTD استفاده نمی‌شود.');
  });
  parser.on('opentag', ({ local, uri }) => {
    depth++;
    if (depth === 1) {
      if (local === 'urlset' || local === 'sitemapindex') {
        kind = local;
      } else {
        warnings.add('ریشه باید urlset یا sitemapindex باشد.');
      }
      rootNamespace = uri;
      if (uri !== namespace) {
        warnings.add(`فضای نام اصلی باید ${namespace} باشد.`);
      }
    } else if (depth === 2) {
      const expected = kind === 'urlset' ? 'url' : 'sitemap';
      if (!kind || local !== expected) {
        warnings.add('فرزند مستقیم ریشه نامعتبر است.');
        return;
      }
      fields.clear();
      lastPosition = -1;
      row = { number: rows.length + 1, locs: [], lastmod: [], issues: [] };
      rows.push(row);
      if (uri !== rootNamespace) {
        row.issues.push('فضای نام این ردیف با ریشه یکسان نیست.');
      }
    } else if (depth === 3 && row && uri === rootNamespace) {
      if (
        local === 'loc' ||
        local === 'lastmod' ||
        (kind === 'urlset' && (local === 'changefreq' || local === 'priority'))
      ) {
        if (fields.has(local)) {
          row.issues.push(`تکرار فیلد ${local}`);
        }
        const position = order.indexOf(local);
        if (position < lastPosition) {
          row.issues.push(`ترتیب نادرست فیلد ${local}`);
        }
        fields.add(local);
        lastPosition = position;
        field = local;
        text = '';
      } else {
        row.issues.push(`برچسب ناشناخته در این ردیف «${local}»`);
      }
    } else if (depth === 3 && row && !uri) {
      row.issues.push('برچسب بدون فضای نام در این ردیف دیده شد.');
    } else if (depth === 4 && field && row) {
      row.issues.push(`${field} فقط باید متن داشته باشد.`);
    }
  });
  const append = (chunk: string) => {
    if (field && depth === 3) {
      text += chunk;
    } else if (depth === 1 && chunk.trim()) {
      warnings.add('متن اضافی در ریشه دیده شد.');
    } else if (depth === 2 && row && chunk.trim()) {
      row.issues.push('متن اضافی بیرون از فیلدها دیده شد.');
    }
  };
  parser.on('text', append);
  parser.on('cdata', append);
  parser.on('closetag', () => {
    if (depth === 3 && field && row) {
      const value = text.trim();
      if (field === 'loc') {
        row.locs.push(value);
      } else if (field === 'lastmod') {
        row.lastmod.push(value);
      } else if (field === 'priority' && !/^(?:0(?:\.\d+)?|1(?:\.0+)?|\.\d+)$/.test(value)) {
        row.issues.push('مقدار priority باید بین صفر و یک باشد.');
      } else if (
        field === 'changefreq' &&
        !['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never'].includes(value)
      ) {
        row.issues.push('مقدار changefreq نامعتبر است.');
      }
      field = undefined;
      text = '';
    }
    if (depth === 2) {
      row = undefined;
    }
    depth--;
  });
  try {
    parser.write(xml).close();
  } catch {
    isValidXml = false;
  }
  return { isValidXml, kind, rows, warnings };
}

export function analyzeSitemapXml(xml: string) {
  let parsed = parseSitemap(xml);
  const { isValidXml } = parsed;
  // Salvage the records behind a malformed declaration for diagnostics only.
  if (!isValidXml && !parsed.rows.length && /^\s*<\?xml\b[^<>]*>/.test(xml)) {
    parsed = parseSitemap(xml.replace(/^\s*<\?xml\b[^<>]*>/, ''));
  }
  const { rows, kind, warnings } = parsed;
  if (!isValidXml) {
    warnings.add('ساختار XML نامعتبر است. نتایج بازیابی‌شده ممکن است ناقص باشند.');
  }
  if (!rows.length) {
    warnings.add('ردیفی برای بررسی پیدا نشد.');
  }
  if (rows.length > 50000) {
    warnings.add('تعداد ردیف‌ها بیش از ۵۰ هزار است.');
  }
  if (new TextEncoder().encode(xml).length > 52428800) {
    warnings.add('حجم ورودی از ۵۰ مگابایت بیشتر است.');
  }
  const locs: string[] = [],
    badLastmod: string[] = [],
    invalidLocs: string[] = [];
  const duplicates = new Set<string>(),
    first = new Map<string, number>();
  for (const row of rows) {
    if (row.locs.length !== 1) {
      row.issues.push('هر ردیف باید دقیقاً یک loc داشته باشد.');
    }
    for (const loc of row.locs) {
      locs.push(loc);
      if (!webUrl(loc) || loc.length >= 2048) {
        invalidLocs.push(loc);
        row.issues.push('مقدار loc خالی، نامعتبر یا بلندتر از حد مجاز است.');
      }
      if (!loc) {
        continue;
      }
      const earlier = first.get(loc);
      if (earlier !== undefined) {
        duplicates.add(loc);
        row.issues.push(`نشانی تکراری است. اولین بار در ردیف ${earlier} آمده است.`);
      } else {
        first.set(loc, row.number);
      }
    }
    for (const value of row.lastmod) {
      if (!validLastmod(value)) {
        badLastmod.push(value);
        row.issues.push(`تاریخ lastmod نامعتبر است «${value || 'خالی'}»`);
      }
    }
  }
  return {
    kind,
    rows,
    urlCount: rows.length,
    locs,
    duplicates: [...duplicates],
    invalidLocs,
    badLastmod,
    warnings: [...warnings],
    isValidXml,
    isValidSitemap: isValidXml && !warnings.size && rows.every((row) => !row.issues.length),
  };
}

export type SitemapReport = ReturnType<typeof analyzeSitemapXml>;
