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
  // 裏写り(紙より少しだけ暗い字)はインクとして数えない
  const [e] = await entries([null, null, null, null]);
  const rows = findRows(e.image);
  const img = { ...e.image, data: new Uint8Array(e.image.data) };
  const r = rows[1];
  for (let y = r.y0 + 20; y < r.y1 - 20; y++)
    for (let x = 300; x < 900; x++) if ((x >> 3) % 2 === 0) img.data[y * img.width + x] = Math.max(0, img.data[y * img.width + x] - 40);
  expect(inkCount(rowInk(img, r))).toBeLessThan(30);
});
