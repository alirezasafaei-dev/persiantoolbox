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
  const paragraphs: { line: string; tag: string }[] = [];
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
    paragraphs.push({ line, tag });
    title = false;
  }
  const blocks: string[] = [];
  for (let index = 0; index < paragraphs.length; index++) {
    const current = paragraphs[index];
    if (!current) {
      continue;
    }
    const next = paragraphs[index + 1];
    const last = paragraphs[index + 2];
    if (/^ماده [۰-۹]+ - .+:$/.test(current.line) && next?.tag === 'p') {
      blocks.push(
        `<div class="clause"><h3>${escape(current.line)}</h3><p>${escape(next.line)}</p></div>`,
      );
      index++;
    } else if (
      current.tag === 'h2' &&
      current.line === 'امضاها' &&
      next?.line.startsWith('امضای ') &&
      last?.line.startsWith('امضای ')
    ) {
      blocks.push(
        `<div class="contract-signatures"><h2>امضاها</h2><p>${escape(next.line)}</p><p>${escape(last.line)}</p></div>`,
      );
      index += 2;
    } else {
      blocks.push(`<${current.tag}>${escape(current.line)}</${current.tag}>`);
    }
  }
  return `<div class="container" dir="rtl">${draft ? `<div class="watermark">${DRAFT_WATERMARK}</div>` : ''}${blocks.join('')}</div>`;
}
