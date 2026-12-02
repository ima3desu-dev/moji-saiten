import { gradePhoto, type GradeOutcome } from '../../src/app/gradePhoto';
import { createImageCompareScorer } from '../../src/scoring/imageCompareScorer';
import { getSet } from '../../src/data/sets';
import { idBitRect } from '../../src/sheet/layout';
import { encodeSheetId } from '../../src/sheet/sheetId';
import { nodeGlyphRenderer } from '../helpers/canvasNode';
import { fillSheet, simulatePhoto, type PhotoOpts } from '../helpers/synth';

const scorer = createImageCompareScorer(nodeGlyphRenderer);
const set = getSet(7)!; // 1年 漢字②
const PX = 6;
const neat = fillSheet(set, (row) => ({ char: set.chars[row] }), PX);
// ふつうの子どもの字に近づけるため、少しずつ崩した用紙
const varied = fillSheet(set, (row, a) => ({ char: set.chars[row], scale: 0.85 + 0.05 * a, dx: 0.03 * (a - 1.5), sy: 1 + 0.04 * a }), PX);

async function run(sheet = neat, opts: Partial<PhotoOpts> = {}, forced?: number) {
  const p = simulatePhoto(sheet, { seed: 1, ...opts });
  return gradePhoto(p.rgba, p.width, p.height, scorer, forced);
}
const okResult = (o: GradeOutcome) => {
  if (o.kind !== 'ok') throw new Error(`not ok: ${JSON.stringify(o.kind === 'retake' ? o : o.kind)}`);
  return o.result;
};

test('end_to_end_neat_sheet', async () => {
  const r = okResult(await run());
  expect(r.setId).toBe(7);
  expect(r.chars.map((c) => c.char)).toEqual(set.chars);
  expect(r.total).toBeGreaterThanOrEqual(85);
});

test('stability_within_5', async () => {
  const perChar: number[][] = set.chars.map(() => []);
  for (let seed = 1; seed <= 6; seed++) {
    const r = okResult(
      await run(varied, {
        seed,
        rotateDeg: ((seed * 7) % 21) - 10,
        perspective: (seed % 4) * 0.05,
        light: 0.6 + (seed % 5) * 0.1,
        noise: 0.03,
      }),
    );
    r.chars.forEach((c, i) => perChar[i].push(c.score!));
  }
  const spreads = perChar.map((xs) => Math.max(...xs) - Math.min(...xs));
  expect(Math.max(...spreads)).toBeLessThanOrEqual(10);
}, 120000);

test('scores_sheet_printed_at_95_percent', async () => {
  // 用紙全体を95%に縮めて印刷した(余白が増えた)状態を作る
  const w = neat.width;
  const h = neat.height;
  const shrunk = { width: w, height: h, data: new Uint8Array(w * h).fill(255) };
  const s = 0.95;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = Math.round((x - w * (1 - s) / 2) / s);
      const v = Math.round((y - h * (1 - s) / 2) / s);
      if (u >= 0 && v >= 0 && u < w && v < h) shrunk.data[y * w + x] = varied.data[v * w + u];
    }
  const a = okResult(await run(varied));
  const b = okResult(await run(shrunk));
  expect(Math.abs(a.total! - b.total!)).toBeLessThanOrEqual(5);
});

test('half_filled_sheet_ignores_empty', async () => {
  const half = fillSheet(set, (row, a) => (a < 2 ? { char: set.chars[row] } : null), PX);
  const r = okResult(await run(half));
  for (const c of r.chars) {
    expect(c.cells.filter((x) => !x.empty)).toHaveLength(2);
    expect(c.score).not.toBeNull();
  }
});

test('unknown_sheet_asks_manual_selection', async () => {
  const dirty = { ...neat, data: new Uint8Array(neat.data) };
  // 白いはずのIDマスを1つ塗る → 検査が合わない
  const r0 = idBitRect(encodeSheetId(7).findIndex((b) => !b));
  for (let y = r0.y * PX; y < (r0.y + r0.h) * PX; y++)
    for (let x = r0.x * PX; x < (r0.x + r0.w) * PX; x++) dirty.data[Math.round(y) * dirty.width + Math.round(x)] = 0;
  const o = await run(dirty);
  expect(o.kind).toBe('chooseSheet');
  const forced = okResult(await run(dirty, {}, 7));
  expect(forced.setId).toBe(7);
  expect(forced.total).toBeGreaterThanOrEqual(85);
});

test('missing_marker_asks_retake', async () => {
  const p = simulatePhoto(neat, { seed: 1 });
  for (let y = 0; y < p.height * 0.3; y++)
    for (let x = 0; x < p.width * 0.3; x++) {
      const i = (y * p.width + x) * 4;
      p.rgba[i] = p.rgba[i + 1] = p.rgba[i + 2] = 100;
    }
  expect(await gradePhoto(p.rgba, p.width, p.height, scorer)).toEqual({ kind: 'retake', reason: 'markers_not_found' });
});

test('blank_sheet_asks_retake_no_ink', async () => {
  // 何も書いていない(または字が見つからない)用紙は、点数を出さずに撮り直しを案内する
  const blank = fillSheet(set, () => null, PX);
  expect(await run(blank)).toEqual({ kind: 'retake', reason: 'no_ink' });
});

test('distorted_photo_scores_match_flat_photo', async () => {
  // レンズのゆがみや紙のたわみがあっても、枠線を字として読まず、点数がほぼ変わらない
  const flat = okResult(await run(varied));
  for (const opts of [{ barrel: 0.02 }, { barrel: -0.02 }, { bend: 0.005 }]) {
    const r = okResult(await run(varied, opts));
    r.chars.forEach((c, i) => expect(Math.abs(c.score! - flat.chars[i].score!)).toBeLessThanOrEqual(5));
  }
}, 120000);
