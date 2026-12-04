import { detectEntries } from '../../src/diary/detectEntries';
import { findRows, rowInk } from '../../src/diary/rows';
import { inkCount } from '../../src/core/image';
import { writeDiary, BOX, ROW_H } from '../helpers/diarySynth';
import { simulatePhoto } from '../helpers/synth';

async function entries(texts: (string | null)[]) {
  const { page } = writeDiary(texts);
  const p = simulatePhoto(page, { seed: 4, outW: 2000, outH: 1500, rotateDeg: 5, perspective: 0.06, light: 0.8, noise: 0.02 });
  const r = await detectEntries(p.rgba, p.width, p.height);
  if ('error' in r) throw new Error(r.error);
  return r.entries;
}

test('finds_three_rows_at_true_positions', async () => {
  const [e] = await entries([null, null, null, null]);
  const rows = findRows(e.image);
  expect(rows).toHaveLength(3);
  const H = e.image.height;
  const lines = [BOX.header, BOX.header + ROW_H, BOX.header + 2 * ROW_H, BOX.h].map((mm) => (mm / BOX.h) * H);
  rows.forEach((r, i) => {
    expect(Math.abs(r.y0 - lines[i])).toBeLessThan(H * 0.03);
    expect(Math.abs(r.y1 - lines[i + 1])).toBeLessThan(H * 0.03);
  });
});

test('ruled_lines_removed_and_writing_kept', async () => {
  const [e] = await entries(['きょうはいい天気でした。', null, null, null]);
  const rows = findRows(e.image);
  const ink = rows.map((r) => inkCount(rowInk(e.image, r)));
  expect(ink[0]).toBeGreaterThan(500); // 1行目に字がある
  expect(ink[1]).toBeLessThan(30); // 罫線は残らない
  expect(ink[2]).toBeLessThan(30);
});

test('faint_show_through_is_not_ink', async () => {
  // 裏写り(紙ごしににじんだ、紙より少しだけ暗い字)はインクとして数えない。
  // 実際の写真の裏写りは、細い線ではなく、にじんでやわらかい
  const [e] = await entries([null, null, null, null]);
  const rows = findRows(e.image);
  const img = { ...e.image, data: new Uint8Array(e.image.data) };
  const r = rows[1];
  const w = img.width;
  // しま模様の暗さを作ってから、ぼかす(紙ごしのにじみ)
  const mask = new Float32Array(w * img.height);
  for (let y = r.y0 + 20; y < r.y1 - 20; y++) for (let x = 300; x < 900; x++) if ((x >> 3) % 2 === 0) mask[y * w + x] = 40;
  const blur = (m: Float32Array, rad: number) => {
    const out = new Float32Array(m.length);
    for (let y = 0; y < img.height; y++)
      for (let x = 0; x < w; x++) {
        let s = 0;
        let n = 0;
        for (let dy = -rad; dy <= rad; dy++)
          for (let dx = -rad; dx <= rad; dx++) {
            const yy = y + dy;
            const xx = x + dx;
            if (yy < 0 || xx < 0 || yy >= img.height || xx >= w) continue;
            s += m[yy * w + xx];
            n++;
          }
        out[y * w + x] = s / n;
      }
    return out;
  };
  const soft = blur(mask, 6);
  for (let i = 0; i < soft.length; i++) img.data[i] = Math.max(0, img.data[i] - Math.round(soft[i]));
  expect(inkCount(rowInk(img, r))).toBeLessThan(100);
});

test('light_thin_pencil_is_ink', async () => {
  // 実際の日記: うすい鉛筆の細い線(紙より 40〜60 くらいしか暗くない)も字として拾う
  const text = 'きょうはいい天気でした。こうえんであそびました。';
  const dark = await entries([text, null, null, null]);
  const { page } = writeDiary([text, null, null, null], { gray: 175, weight: 400 });
  const p = simulatePhoto(page, { seed: 4, outW: 2000, outH: 1500, rotateDeg: 5, perspective: 0.06, light: 0.8, noise: 0.02 });
  const r = await detectEntries(p.rgba, p.width, p.height);
  if ('error' in r) throw new Error(r.error);
  const light = r.entries[0].image;
  const darkInk = inkCount(rowInk(dark[0].image, findRows(dark[0].image)[0]));
  const lightInk = inkCount(rowInk(light, findRows(light)[0]));
  expect(lightInk).toBeGreaterThan(darkInk * 0.35);
  // 書いてある枠として選ばれる
  const inked = r.entries.map((e) => e.inked);
  expect(inked.indexOf(Math.max(...inked))).toBe(0);
});

test('red_pen_marks_are_not_ink', async () => {
  // 先生の赤ペンの丸や書きこみは、子どもの字として数えない
  const text = 'きょうはいい天気でした。';
  const { page } = writeDiary([text, null, null, null]);
  const p = simulatePhoto(page, { seed: 4, outW: 2000, outH: 1500 });
  const count = async (rgba: Uint8ClampedArray) => {
    const r = await detectEntries(rgba, p.width, p.height);
    if ('error' in r) throw new Error(r.error);
    const e = r.entries[0].image;
    return inkCount(rowInk(e, findRows(e)[0]));
  };
  const plain = await count(p.rgba);
  const red = new Uint8ClampedArray(p.rgba);
  // 1つ目の枠の1行目あたりに、赤い丸を2つ描く
  for (const [cx, cy] of [[520, 330], [760, 335]])
    for (let a = 0; a < 2 * Math.PI; a += 0.002)
      for (let t = -2; t <= 2; t++) {
        const x = Math.round(cx + (60 + t) * Math.cos(a));
        const y = Math.round(cy + (35 + t) * Math.sin(a));
        const i = (y * p.width + x) * 4;
        red[i] = 210;
        red[i + 1] = 50;
        red[i + 2] = 50;
      }
  expect(Math.abs((await count(red)) - plain)).toBeLessThan(plain * 0.05);
});
