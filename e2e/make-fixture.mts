// e2e 用の「撮影写真」を作る: npx tsx e2e/make-fixture.mts
import { createCanvas } from '@napi-rs/canvas';
import { writeFileSync } from 'node:fs';
import { getSet } from '../src/data/sets';
import { fillSheet, simulatePhoto } from '../test/helpers/synth';

const set = getSet(6)!;
const sheet = fillSheet(set, (row, a) => ({ char: set.chars[row], scale: 0.9 + 0.04 * a, dx: 0.02 * (a - 1.5) }));
const p = simulatePhoto(sheet, { seed: 4, rotateDeg: 6, perspective: 0.08, light: 0.8, noise: 0.03, outW: 1200, outH: 1600 });
const c = createCanvas(p.width, p.height);
const ctx = c.getContext('2d');
const img = ctx.createImageData(p.width, p.height);
img.data.set(p.rgba);
ctx.putImageData(img, 0, 0);
writeFileSync(new URL('./fixtures/neat-photo.jpg', import.meta.url), c.toBuffer('image/jpeg', 90));

// 日記のページ(2つ目の枠に書いてある)
import { writeDiary } from '../test/helpers/diarySynth';
export const DIARY_TEXT = 'きょうは、こうえんでともだちとあそびました。とても楽しかったです。';
{
  const { page: diary } = writeDiary([null, DIARY_TEXT, null, null]);
  const d = simulatePhoto(diary, { seed: 9, rotateDeg: 3, perspective: 0.05, light: 0.85, noise: 0.02, outW: 2000, outH: 1500 });
  const dc = createCanvas(d.width, d.height);
  const dctx = dc.getContext('2d');
  const dimg = dctx.createImageData(d.width, d.height);
  dimg.data.set(d.rgba);
  dctx.putImageData(dimg, 0, 0);
  writeFileSync(new URL('./fixtures/diary-photo.jpg', import.meta.url), dc.toBuffer('image/jpeg', 90));
}
