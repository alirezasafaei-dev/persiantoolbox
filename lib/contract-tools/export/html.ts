import { DRAFT_WATERMARK } from '@/lib/contract-tools/types';

function escape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Only structural separators emitted by the existing renderer are decorative.
// User-supplied values are escaped, and the original disclaimer is preserved.
export function contractTextToHtml(text: string, draft: boolean): string {
  const lines = text.split(/\r?\n/);
  let title = true;
  const blocks: string[] = [];
  for (const [index, value] of lines.entries()) {
    const line = value.trim();
    if (/^[═─]{10,}$/.test(line)) {
      continue;
    }
    if (!line) {
      continue;
    }
    if (index < 4 && line === `⚠ ${DRAFT_WATERMARK}`) {
      continue;
    }
    let tag = 'p';
    if (title) {
      tag = 'h1';
    } else if (
      /^─{10,}$/.test(lines[index - 1]?.trim() ?? '') &&
      /^─{10,}$/.test(lines[index + 1]?.trim() ?? '')
    ) {
      tag = 'h2';
    }
    blocks.push(`<${tag}>${escape(line)}</${tag}>`);
    title = false;
  }
  return `<div class="container" dir="rtl">${draft ? `<div class="watermark">${DRAFT_WATERMARK}</div>` : ''}${blocks.join('')}</div>`;
}
