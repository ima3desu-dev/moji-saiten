import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { detectEntries } from '../../src/diary/detectEntries';
import { prepareOcrRows, readDiaryText } from '../../src/diary/ocr';
import type { GrayImage } from '../../src/core/image';
import { writeDiary } from '../helpers/diarySynth';
import { simulatePhoto } from '../helpers/synth';
import { createCanvas } from '@napi-rs/canvas';

const TEXT = 'あさ、早く起きて犬のさんぽに行きました。空がきれいでした。';

async function entryWith(text: string) {
  const { page } = writeDiary([text, null, null, null]);
  const p = simulatePhoto(page, { seed: 3, outW: 2000, outH: 1500, rotateDeg: 2, light: 0.85, noise: 0.02 });
  const r = await detectEntries(p.rgba, p.width, p.height);
  if ('error' in r) throw new Error(r.error);
  return r.entries[0];
}

test('prepares_only_rows_with_writing_as_clean_black_on_white', async () => {
  const rows = prepareOcrRows(await entryWith('きょうはいい天気でした'));
  expect(rows).toHaveLength(1); // 字があるのは1行目だけ
  const img = rows[0];
  const dark = img.data.filter((v) => v === 0).length;
  const white = img.data.filter((v) => v === 255).length;
  expect(dark + white).toBe(img.data.length); // 白か黒だけ(罫線・灰色なし)
  expect(dark).toBeGreaterThan(500);
  expect(img.data[0]).toBe(255); // まわりは白い余白
});

test('joins_rows_and_drops_spaces', async () => {
  const calls: GrayImage[] = [];
  const text = await readDiaryText(await entryWith(TEXT + TEXT), async (img) => {
    calls.push(img);
    return calls.length === 1 ? 'あさ、 早く\n' : ' 起きて ';
  });
  expect(calls.length).toBeGreaterThanOrEqual(2); // 2行にまたがる
  expect(text.startsWith('あさ、早く起きて')).toBe(true);
  expect(text).not.toMatch(/\s/);
});

// 本物の文字認識(Tesseract.js)で、合成した日記が8割以上読めること
test('tesseract_reads_synthetic_diary', async () => {
  const require = createRequire(import.meta.url);
  const { createWorker } = require('tesseract.js');
  const langPath = fileURLToPath(new URL('../../node_modules/@tesseract.js-data/jpn/4.0.0_best_int', import.meta.url));
  const worker = await createWorker('jpn', 1, { langPath, gzip: true, cacheMethod: 'none' });
  await worker.setParameters({ tessedit_pageseg_mode: '7' });
  try {
    const toPng = (g: GrayImage) => {
      const c = createCanvas(g.width, g.height);
      const ctx = c.getContext('2d');
      const id = ctx.createImageData(g.width, g.height);
      for (let i = 0; i < g.data.length; i++) {
        id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = g.data[i];
        id.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(id, 0, 0);
      return c.toBuffer('image/png');
    };
    const text = await readDiaryText(await entryWith(TEXT), async (img) => (await worker.recognize(toPng(img))).data.text);
    const lev = (a: string, b: string) => {
      const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
      for (let j = 1; j <= b.length; j++) d[0][j] = j;
      for (let i = 1; i <= a.length; i++)
        for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      return d[a.length][b.length];
    };
    expect(1 - lev(text, TEXT) / TEXT.length).toBeGreaterThanOrEqual(0.8);
  } finally {
    await worker.terminate();
  }
}, 60000);
