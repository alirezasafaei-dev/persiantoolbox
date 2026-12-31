// Parse locally, without consulting DNS, following links or loading the supplied document.
const scheme = /^[a-z][a-z0-9+.-]*:/i;
export const isRelativeReference = (value: string) => !scheme.test(value);

export function webUrl(value: string, base?: URL): URL | undefined {
  const text = value.trim();
  // URL() repairs incomplete protocols and silently drops tabs and line breaks.
  if (!text || /[\s\\<>"\p{Cc}]|%(?![\da-f]{2})/iu.test(text)) {
    return;
  }
  if (scheme.test(text) && !/^https?:\/\/[^/?#]/i.test(text)) {
    return;
  }
  if (text.startsWith('//') && !/^\/\/[^/?#]/.test(text)) {
    return;
  }
  try {
    const url = new URL(text, base);
    if ((url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password) {
      return url;
    }
  } catch {
    return;
  }
  return undefined;
}

export function documentKey(url: URL) {
  return url.href.split('#', 1)[0] ?? url.href;
}
