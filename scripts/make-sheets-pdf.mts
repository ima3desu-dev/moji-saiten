// 全セットの練習用紙を1つの PDF(A4・1セット1ページ)にする: npx tsx scripts/make-sheets-pdf.mts
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PRACTICE_SETS } from '../src/data/sets';
import { renderSheetSvg } from '../src/sheet/renderSheet';

const root = fileURLToPath(new URL('../', import.meta.url));
const font = `file://${root}public/fonts/KleeOne-Regular-subset.ttf`;
const pages = PRACTICE_SETS.map((s) => `<div class="page">${renderSheetSvg(s)}</div>`).join('');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: 'Klee One'; src: url('${font}'); }
@page { size: A4; margin: 0; }
html, body { margin: 0; }
.page { width: 210mm; height: 297mm; page-break-after: always; overflow: hidden; }
.page svg { display: block; width: 210mm; height: 297mm; }
</style></head><body>${pages}</body></html>`;

mkdirSync(`${root}dist-sheets`, { recursive: true });
const out = `${root}dist-sheets/moji-saiten-sheets.pdf`;
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.pdf({ path: out, format: 'A4', printBackground: true, margin: { top: '0', right: '0', bottom: '0', left: '0' } });
await browser.close();
console.log(`wrote ${out} (${PRACTICE_SETS.length} pages)`);
