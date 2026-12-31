import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { minify } from 'terser';

const source = 'node_modules/pdfjs-dist';
copyFileSync(`${source}/build/pdf.worker.min.mjs`, 'public/pdf.worker.min.mjs');
cpSync(`${source}/cmaps`, 'public/pdfjs/cmaps', { recursive: true });
cpSync(`${source}/standard_fonts`, 'public/pdfjs/standard_fonts', { recursive: true });

// Keep the stock worker for older clients. Our pnpm patch is on the readable
// worker source, not the vendor's minified bundle. Preserve its license notice.
const input = readFileSync(`${source}/build/pdf.worker.mjs`, 'utf8');
if (!input.includes('getRaw("ActualText")') || !input.includes('mappedVisual')) {
  throw new Error('Missing PDF text worker patch');
}
const worker = await minify(input, {
  module: true,
  compress: false,
  format: {
    comments: /@licstart/,
    preamble:
      '/* Modified by PersianToolbox to expose short ActualText spans and bounded glyph hints. */',
  },
});
if (
  !worker.code?.includes('@licend') ||
  !worker.code.includes('actualText') ||
  !worker.code.includes('mappedVisual')
) {
  throw new Error('Incomplete PDF text worker');
}
mkdirSync('public/pdfjs/text', { recursive: true });
writeFileSync('public/pdfjs/text/pdf.worker.min.mjs', worker.code);
