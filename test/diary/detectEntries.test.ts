import { detectEntries } from '../../src/diary/detectEntries';
import { DIARY } from '../../src/diary/layout';
import { writeDiary, BOX, SHEET } from '../helpers/diarySynth';
import { simulatePhoto, type PhotoOpts } from '../helpers/synth';
import type { GrayImage } from '../../src/core/image';

const TEXT = 'きょうは、こうえんでともだちとあそびました。とてもたのしかったです。';

async function detect(texts: (string | null)[], opts: Partial<PhotoOpts> = {}) {
  const { page } = writeDiary(texts);
  const p = simulatePhoto(page, { seed: 3, outW: 2000, outH: 1500, ...opts });
  const r = await detectEntries(p.rgba, p.width, p.height);
  if ('error' in r) throw new Error(r.error);
  return r.entries;
}

/** 補正後の枠の上から 17% あたりに、日付欄の下の線(横いっぱいの濃い線)があること */
function headerAtTop(img: GrayImage) {
  let best = 0;
  let bestY = 0;
  for (let y = 0; y < img.height; y++) {
    let s = 0;
    for (let x = Math.round(img.width * 0.05); x < img.width * 0.95; x++) s += 255 - img.data[y * img.width + x];
    if (y > img.height * 0.08 && y < img.height * 0.92 && s > best) {
      best = s;
      bestY = y;
    }
  }
  return Math.abs(bestY / img.height - (BOX.header / BOX.h)) < 0.04;
}

test('finds_four_entries_in_order', async () => {
  const entries = await detect([null, null, null, null]);
  expect(entries).toHaveLength(4);
  for (const e of entries) {
    expect(e.image.height).toBe(DIARY.entryHeight);
    expect(e.image.width / e.image.height).toBeCloseTo(BOX.w / BOX.h, 0);
    expect(headerAtTop(e.image)).toBe(true);
  }
});

test('rotated_photo', async () => {
  const entries = await detect([TEXT, null, null, null], { rotateDeg: 8, perspective: 0.1, light: 0.7, noise: 0.03 });
  expect(entries).toHaveLength(4);
  expect(entries.map((e) => headerAtTop(e.image))).toEqual([true, true, true, true]);
});

test('upside_down_photo_keeps_order', async () => {
  const entries = await detect([TEXT, null, null, null], { rotateDeg: 180 });
  expect(entries).toHaveLength(4);
  expect(headerAtTop(entries[0].image)).toBe(true);
  expect(entries[0].inked).toBeGreaterThan(entries[1].inked * 2); // 1つ目の枠に書いてある
});

test('marks_inked_entry', async () => {
  const entries = await detect([null, null, TEXT, null]);
  const inked = entries.map((e) => e.inked);
  const max = inked.indexOf(Math.max(...inked));
  expect(max).toBe(2);
  for (const i of [0, 1, 3]) expect(inked[i]).toBeLessThan(inked[2] / 2);
});

test('single_entry_close_up', async () => {
  // 1日分の枠だけを大きく撮った写真
  const { page } = writeDiary([TEXT, null, null, null]);
  const px = page.width / SHEET.w;
  const top = Math.round((BOX.top - 6) * px);
  const h = Math.round((BOX.h + 12) * px);
  const crop = { width: page.width, height: h, data: page.data.slice(top * page.width, (top + h) * page.width) };
  const p = simulatePhoto(crop, { seed: 2, outW: 2000, outH: 700, rotateDeg: 2 });
  const r = await detectEntries(p.rgba, p.width, p.height);
  if ('error' in r) throw new Error(r.error);
  expect(r.entries).toHaveLength(1);
  expect(headerAtTop(r.entries[0].image)).toBe(true);
});

test('no_entries_error', async () => {
  const blank = { width: 600, height: 400, data: new Uint8Array(600 * 400).fill(230) };
  const p = simulatePhoto(blank, { seed: 1, outW: 800, outH: 600 });
  expect(await detectEntries(p.rgba, p.width, p.height)).toEqual({ error: 'no_entries' });
});

test('orientation_uses_whole_line_pattern_not_darkest_line', async () => {
  // 実際の紙では、点線のほうが日付欄の線より濃く写ることがある
  const { page } = writeDiary([null, null, null, null]);
  const px = page.width / SHEET.w;
  // 日付欄の下の線をうすくする(点線のほうが濃くなる)
  for (let i = 0; i < 4; i++) {
    const y = Math.round((BOX.top + i * (BOX.h + BOX.gap) + BOX.header) * px);
    for (let yy = y - 2; yy <= y + 2; yy++)
      for (let x = Math.round(BOX.x * px) + 3; x < Math.round((BOX.x + BOX.w) * px) - 3; x++) {
        const k = yy * page.width + x;
        if (page.data[k] < 200) page.data[k] = 175;
      }
  }
  for (const rotateDeg of [0, 180]) {
    const p = simulatePhoto(page, { seed: 5, outW: 2000, outH: 1500, rotateDeg });
    const r = await detectEntries(p.rgba, p.width, p.height);
    if ('error' in r) throw new Error(r.error);
    expect(r.entries.map((e) => headerAtTopByPattern(e.image))).toEqual([true, true, true, true]);
  }
});

/** 日付欄の線(17%)・点線(44%、72%)の位置に線がある向きか */
function headerAtTopByPattern(img: GrayImage) {
  const prof = (f: number) => {
    let best = 0;
    for (let y = Math.round(img.height * (f - 0.03)); y < img.height * (f + 0.03); y++) {
      let s = 0;
      for (let x = Math.round(img.width * 0.05); x < img.width * 0.95; x += 2) s += 255 - img.data[y * img.width + x];
      best = Math.max(best, s);
    }
    return best;
  };
  const top = prof(0.17) + prof(0.44) + prof(0.72);
  const flipped = prof(0.83) + prof(0.56) + prof(0.28);
  return top > flipped;
}
