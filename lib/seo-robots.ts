import { webUrl } from './seo-url';

type Rule = { allow: boolean; path: string; line: string; length: number };
type Group = { agents: string[]; rules: Rule[]; started: boolean; invalid: boolean };

// Compare octets, preserving distinctions such as encoded "/" versus a real separator.
// Escaped wildcard and dollar characters stay literal.
function pathOctets(path: string) {
  return path.replace(/%[\da-f]{2}|\P{ASCII}/giu, (value) => {
    if (!value.startsWith('%')) {
      return encodeURIComponent(/[\ud800-\udfff]/u.test(value) ? '\ufffd' : value);
    }
    const char = String.fromCharCode(parseInt(value.slice(1), 16));
    return /[A-Za-z0-9._~-]/.test(char) ? char : value.toUpperCase();
  });
}

// Match pieces as literal text. Only '*' and a final '$' have special meaning.
function matches(path: string, pattern: string) {
  const anchored = pattern.endsWith('$');
  const parts = (anchored ? pattern.slice(0, -1) : pattern).split('*');
  const first = parts.shift() ?? '';
  if (!path.startsWith(first)) {
    return false;
  }
  if (!parts.length) {
    return !anchored || path === first;
  }
  const last = anchored ? (parts.pop() ?? '') : '';
  if (!path.endsWith(last)) {
    return false;
  }
  let cursor = first.length;
  for (const part of parts) {
    const index = path.indexOf(part, cursor);
    if (index === -1) {
      return false;
    }
    cursor = index + part.length;
  }
  return cursor <= path.length - last.length;
}

function validPath(value: string) {
  return value.startsWith('/') && !/[\s#\p{Cc}]|%(?![\da-f]{2})/iu.test(value);
}
function validAgent(value: string) {
  return value === '*' || /^[a-z_-]+$/i.test(value);
}

export function analyzeRobotsTxt(content: string, path = '', agent = '*') {
  const lines = content
    .split(/\r\n?|\n/)
    .map((l) => l.replace(/#.*/, '').trim())
    .filter(Boolean);
  const groups: Group[] = [];
  const disallows: string[] = [],
    allows: string[] = [],
    sitemaps: string[] = [],
    issues: string[] = [],
    recommendations: string[] = [];
  let current: Group | undefined;
  let hasCrawlDelay = false;
  for (const line of lines) {
    const split = line.indexOf(':');
    if (split < 1) {
      issues.push(`سطر بدون نام یا جداکنندهٔ معتبر «${line}»`);
      continue;
    }
    const key = line.slice(0, split).trim().toLowerCase(),
      value = line.slice(split + 1).trim();
    if (key === 'user-agent') {
      if (!current || current.started) {
        current = { agents: [], rules: [], started: false, invalid: false };
        groups.push(current);
      }
      if (validAgent(value)) {
        current.agents.push(value.toLowerCase());
      } else {
        issues.push(`نام User-agent نامعتبر است «${value}»`);
      }
    } else if (key === 'sitemap') {
      sitemaps.push(value);
    } else if (key === 'allow' || key === 'disallow') {
      const allow = key === 'allow';
      (allow ? allows : disallows).push(line);
      if (!current?.agents.length) {
        issues.push(`پیش از دستور «${line}» یک User-agent معتبر لازم است.`);
        continue;
      }
      current.started = true;
      if (!value) {
        continue;
      }
      if (!validPath(value)) {
        current.invalid = true;
        issues.push(`مسیر نامعتبر در «${line}»`);
        continue;
      }
      const normalized = pathOctets(value);
      const length = normalized.replace(/\$$/, '').replace(/%[\da-f]{2}/gi, '-').length;
      current.rules.push({ allow, path: normalized, line, length });
    } else if (key === 'crawl-delay') {
      hasCrawlDelay = true;
    } else if (key === 'host' && /^https?:/i.test(value)) {
      issues.push('برای Host فقط نام دامنه را بنویسید.');
    }
  }
  const invalidSitemaps = sitemaps.filter((v) => !webUrl(v));
  for (const url of invalidSitemaps) {
    issues.push(`نشانی Sitemap نامعتبر است «${url || 'خالی'}»`);
  }
  const hasUserAgent = groups.some((g) => g.agents.length > 0);
  if (!lines.length) {
    issues.push('فایل خالی است.');
  }
  if (!hasUserAgent) {
    issues.push('User-agent معتبر مشخص نشده است.');
  }
  if (!sitemaps.length) {
    recommendations.push('می‌توانید نشانی کامل Sitemap را اضافه کنید.');
  }
  const name = agent.trim().toLowerCase() || '*';
  const specific = groups.filter((g) => g.agents.includes(name));
  const selected = specific.length ? specific : groups.filter((g) => g.agents.includes('*'));
  const rules = selected.flatMap((g) => g.rules);
  if (rules.some((r) => !r.allow && r.path === '/')) {
    recommendations.push(
      rules.some((r) => r.allow)
        ? 'این گروه محدودیت ریشه و استثنا دارد. مسیرهای مختلف را آزمایش کنید.'
        : 'در این گروه دسترسی از ریشه محدود شده است.',
    );
  }
  let winner: Rule | undefined;
  let decision: 'allow' | 'disallow' | 'unknown' = 'unknown';
  const probe = path.trim();
  if (!validAgent(name)) {
    issues.push('نام ربات آزمایشی معتبر نیست.');
  } else if (probe && !validPath(probe)) {
    issues.push('مسیر آزمایشی باید با / شروع شود و فاصله یا قطعهٔ # نداشته باشد.');
  } else if (probe && selected.some((g) => g.invalid)) {
    issues.push('دستور نامعتبر در گروه انتخاب‌شده مانع نتیجه‌گیری است.');
  } else if (probe && selected.length) {
    const normalized = pathOctets(probe);
    for (const rule of rules) {
      if (
        matches(normalized, rule.path) &&
        (!winner || rule.length > winner.length || (rule.length === winner.length && rule.allow))
      ) {
        winner = rule;
      }
    }
    decision = winner && !winner.allow ? 'disallow' : 'allow';
  } else if (probe) {
    issues.push('گروه متناسب با ربات پیدا نشد.');
  }
  return {
    lines,
    hasUserAgent,
    sitemaps,
    invalidSitemaps,
    allows,
    disallows,
    hasCrawlDelay,
    issues,
    recommendations,
    decision,
    rule: winner?.line,
    groupCount: selected.length,
  };
}

export type RobotsReport = ReturnType<typeof analyzeRobotsTxt>;
