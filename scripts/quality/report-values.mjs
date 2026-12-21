// Search Console exports use a suffix for percentages. A marker in the
// middle of a value must never concatenate two different numbers.
export function toNumber(value) {
  const text = String(value ?? '')
    .trim()
    .replaceAll(',', '');
  const parsed = Number(text.endsWith('%') ? text.slice(0, -1) : text);
  return Number.isFinite(parsed) ? parsed : 0;
}

const entities = { '&quot;': '"', '&#34;': '"', '&amp;': '&', '&lt;': '<', '&gt;': '>' };

export function parseJsonLd(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    // Some exports encode their delimiters. Never decode an entity twice.
    const decoded = raw.replace(/&(?:quot|#34|amp|lt|gt);/g, (entity) => entities[entity]);
    return JSON.parse(decoded);
  }
}

export function markdownCell(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('\\', '\\\\')
    .replaceAll('|', '\\|')
    .replace(/[\r\n]+/g, ' ');
}
