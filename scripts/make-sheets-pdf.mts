// 練習用紙の PDF を作る(A4、1セット1ページ): npm run sheets
// public/sheets/ に、セットごとの PDF と、グループ(ひらがな・学年)ごとにまとめた PDF を書き出す。
// リポジトリには入れず、公開のとき(GitHub Actions)に毎回作る。
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GROUPS, PRACTICE_SETS, setsInGroup } from '../src/data/sets';
import { renderSheetSvg } from '../src/sheet/renderSheet';
import { groupPdfPath, sheetPdfPath } from '../src/sheet/sheetPdf';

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

rmSync(`${pub}sheets`, { recursive: true, force: true });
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

for (const s of PRACTICE_SETS) await writePdf([renderSheetSvg(s)], sheetPdfPath(s.id));
for (const g of GROUPS) await writePdf(setsInGroup(g.key).map((s) => renderSheetSvg(s)), groupPdfPath(g.key));
await browser.close();
console.log(`wrote ${PRACTICE_SETS.length} sheet PDFs + ${GROUPS.length} group PDFs to public/sheets/`);
