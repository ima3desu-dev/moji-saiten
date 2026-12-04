import { detectEntries } from '../../src/diary/detectEntries';
import { findRows, rowInk, rowSideMargin } from '../../src/diary/rows';
import { segment } from '../../src/diary/segment';
import { tokenize } from '../../src/diary/tokens';
import { writeDiary, BOX, type WriteOpts } from '../helpers/diarySynth';
import { simulatePhoto } from '../helpers/synth';

/** 1つ目の枠に text を書いて撮り、typed を入力したとして区切る。正解の位置と比べられるようにして返す */
async function run(text: string, typed = text, opts: WriteOpts = {}) {
  const { page, truth } = writeDiary([text, null, null, null], opts);
  const p = simulatePhoto(page, { seed: 6, outW: 2000, outH: 1500, rotateDeg: 3, perspective: 0.04, light: 0.85, noise: 0.02 });
  const r = await detectEntries(p.rgba, p.width, p.height);
  if ('error' in r) throw new Error(r.error);
  const e = r.entries[0].image;
  const rows = findRows(e).map((row) => rowInk(e, row));
  const seg = segment(rows, tokenize(typed));
  const W = rows[0].width;
  // 正解(mm)を、行の画像の x(px)に直す
  const toPx = (mm: number) => ((mm - BOX.x) / BOX.w) * e.width - rowSideMargin(e.width);
  const truthPx = truth.map((t) => ({ row: t.row, x0: toPx(t.x0), x1: toPx(t.x1), char: t.token.char }));
  return { seg, truthPx, W };
}

function expectMatches(seg: Awaited<ReturnType<typeof run>>['seg'], truth: Awaited<ReturnType<typeof run>>['truthPx']) {
  expect(seg.ok).toBe(true);
  expect(seg.boxes).toHaveLength(truth.length);
  const bad: string[] = [];
  seg.boxes.forEach((b, i) => {
    const t = truth[i];
    const c = (b.x0 + b.x1) / 2;
    const tc = (t.x0 + t.x1) / 2;
    // 「、。」は採点しない。字の形が幅の左下に寄っているので、位置はおおまかでよい
    const tol = seg.boxes.length && /[、。,.!?！？「」]/.test(t.char) ? 0.6 : 0.35;
    if (b.row !== t.row || Math.abs(c - tc) > (t.x1 - t.x0) * tol) bad.push(`${t.char}: row ${b.row}/${t.row} center ${c.toFixed(0)}/${tc.toFixed(0)}`);
  });
  expect(bad).toEqual([]);
}

test('segments_simple_sentence', async () => {
  const { seg, truthPx } = await run('きょうはいい天気でした');
  expectMatches(seg, truthPx);
});

test('split_kanji_stay_whole', async () => {
  // 離れた部分のある字(川・林・竹・明・小・八・川)
  const { seg, truthPx } = await run('川の林で竹と明るい小さな八百屋を見た');
  expectMatches(seg, truthPx);
});

test('small_kana_and_punct', async () => {
  const { seg, truthPx } = await run('きょうは、しゅくだいをやった。ちょっとむずかしかった。');
  expectMatches(seg, truthPx);
});

test('text_spanning_rows', async () => {
  const text = 'きょうは、こうえんでともだちとあそびました。とてもたのしかったです。またいきたいな。あしたもはれるといいな。';
  const { seg, truthPx } = await run(text);
  expect(new Set(truthPx.map((t) => t.row)).size).toBeGreaterThan(1);
  expectMatches(seg, truthPx);
});

test('spaces_and_newlines_in_typed_text_are_ignored', async () => {
  const { seg, truthPx } = await run('きょうはいい天気でした', 'きょうは\nいい 天気でした');
  expectMatches(seg, truthPx);
});

test('mismatch_detected', async () => {
  // 書いた量に対して、入力した文章が短すぎる・長すぎる
  const long = 'きょうは、こうえんでともだちとあそびました。とてもたのしかったです。';
  expect((await run(long, 'きょうは')).seg.ok).toBe(false);
  expect((await run('きょうは', long)).seg.ok).toBe(false);
});

test('every_box_has_its_own_ink (punctuation not swallowed by the char before)', async () => {
  // 「は、」で、、が は の範囲に入り、、の範囲が空になっていた
  const text = 'きょうは、こうえんでともだちとあそびました。とても楽しかったです。';
  const { page } = writeDiary([null, text, null, null]);
  const p = simulatePhoto(page, { seed: 9, rotateDeg: 3, perspective: 0.05, light: 0.85, noise: 0.02, outW: 2000, outH: 1500 });
  const r = await detectEntries(p.rgba, p.width, p.height);
  if ('error' in r) throw new Error(r.error);
  const e = r.entries[1].image;
  const rows = findRows(e).map((row) => rowInk(e, row));
  const seg = segment(rows, tokenize(text));
  expect(seg.ok).toBe(true);
  const empty = seg.boxes
    .map((b, i) => {
      let n = 0;
      const img = rows[b.row];
      for (let y = 0; y < img.height; y++) for (let x = b.x0; x < b.x1; x++) n += img.data[y * img.width + x];
      return n === 0 ? `${[...text][i]}#${i}` : null;
    })
    .filter(Boolean);
  expect(empty).toEqual([]);
});
