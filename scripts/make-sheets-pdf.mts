// 練習用紙の PDF を作る(A4、1セット1ページ): npm run sheets
// public/sheets/ に、セットごとの PDF・全セットの PDF・manifest.json(用紙の見た目のハッシュ)を書き出す。
// 用紙のレイアウトや練習セットを変えたら、作り直してコミットする(テストが古い PDF を検出する)。
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PRACTICE_SETS } from '../src/data/sets';
import { renderSheetSvg } from '../src/sheet/renderSheet';
import { ALL_SHEETS_PDF, sheetPdfPath } from '../src/sheet/sheetPdf';

const root = fileURLToPath(new URL('../', import.meta.url));
const pub = `${root}public/`;
// フォントはページに埋め込む(file:// の URL は空のページから読めず、別のフォントに置き換わってしまうため)
const font = `data:font/ttf;base64,${readFileSync(`${pub}fonts/KleeOne-Regular-subset.ttf`).toString('base64')}`;
const doc = (svgs: string[]) => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: 'Klee One'; src: url('${font}'); }
@page { size: A4; margin: 0; }
html, body { margin: 0; }
.page { width: 210mm; height: 297mm; page-break-after: always; overflow: hidden; }
.page:last-child { page-break-after: auto; }
.page svg { display: block; width: 210mm; height: 297mm; }
</style></head><body>${svgs.map((s) => `<div class="page">${s}</div>`).join('')}</body></html>`;

mkdirSync(`${pub}sheets`, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
async function writePdf(svgs: string[], path: string) {
  await page.setContent(doc(svgs), { waitUntil: 'load' });
  const ok = await page.evaluate(async () => {
    await document.fonts.load('48px "Klee One"', '山');
    return document.fonts.check('48px "Klee One"', '山');
  });
  if (!ok) throw new Error('Klee One を読み込めませんでした(お手本が別のフォントになります)');
  await page.pdf({ path: pub + path, format: 'A4', printBackground: true, margin: { top: '0', right: '0', bottom: '0', left: '0' } });
}

const manifest: Record<string, string> = {};
for (const s of PRACTICE_SETS) {
  const svg = renderSheetSvg(s);
  manifest[String(s.id)] = createHash('sha256').update(svg).digest('hex');
  await writePdf([svg], sheetPdfPath(s.id));
}
await writePdf(PRACTICE_SETS.map((s) => renderSheetSvg(s)), ALL_SHEETS_PDF);
writeFileSync(`${pub}sheets/manifest.json`, JSON.stringify(manifest, null, 2) + '\n');
await browser.close();
console.log(`wrote ${PRACTICE_SETS.length} sheet PDFs + ${ALL_SHEETS_PDF} to public/sheets/`);
