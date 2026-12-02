import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PRACTICE_SETS } from '../../src/data/sets';
import { renderSheetSvg } from '../../src/sheet/renderSheet';
import { sheetPdfPath, ALL_SHEETS_PDF } from '../../src/sheet/sheetPdf';

const pub = fileURLToPath(new URL('../../public/', import.meta.url));
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

test('every_set_has_a_pdf', () => {
  for (const s of PRACTICE_SETS) expect(existsSync(pub + sheetPdfPath(s.id))).toBe(true);
  expect(existsSync(pub + ALL_SHEETS_PDF)).toBe(true);
});

test('pdfs_are_up_to_date_with_the_sheet_layout', () => {
  // 用紙の見た目(SVG)を変えたら `npm run sheets` で PDF を作り直すこと
  const manifest = JSON.parse(readFileSync(pub + 'sheets/manifest.json', 'utf8')) as Record<string, string>;
  for (const s of PRACTICE_SETS) expect(manifest[String(s.id)]).toBe(sha(renderSheetSvg(s)));
});
