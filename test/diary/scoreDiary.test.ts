import { detectEntries } from '../../src/diary/detectEntries';
import { gradeDiaryEntry, DIARY_ADVICE } from '../../src/diary/gradeDiary';
import { createImageCompareScorer } from '../../src/scoring/imageCompareScorer';
import { nodeGlyphRenderer } from '../helpers/canvasNode';
import { writeDiary, type WriteOpts } from '../helpers/diarySynth';
import { simulatePhoto } from '../helpers/synth';

const scorer = createImageCompareScorer(nodeGlyphRenderer);
const TEXT = 'きょうは、こうえんでともだちとあそびました。とても楽しかったです。';

async function grade(written: string, opts: WriteOpts = {}, typed = written) {
  const { page } = writeDiary([written, null, null, null], opts);
  const p = simulatePhoto(page, { seed: 8, outW: 2000, outH: 1500, rotateDeg: 2, light: 0.85, noise: 0.02 });
  const r = await detectEntries(p.rgba, p.width, p.height);
  if ('error' in r) throw new Error(r.error);
  return gradeDiaryEntry(r.entries[0], typed, scorer, nodeGlyphRenderer);
}
const ok = (g: Awaited<ReturnType<typeof grade>>) => {
  if (g.kind !== 'ok') throw new Error(g.kind);
  return g.result;
};

test('neat_diary_scores_high', async () => {
  const r = ok(await grade(TEXT));
  expect(r.total).toBeGreaterThanOrEqual(80);
  expect(r.metrics.size).toBeGreaterThanOrEqual(80);
  expect(r.metrics.line).toBeGreaterThanOrEqual(80);
  expect(r.metrics.spacing).toBeGreaterThanOrEqual(80);
  // 「、。」は採点しない
  expect(r.chars.filter((c) => c.char === '、' || c.char === '。').every((c) => c.score === null)).toBe(true);
  expect(r.chars.filter((c) => c.score !== null).length).toBeGreaterThan(25);
}, 60000);

test('uneven_sizes_flagged', async () => {
  const r = ok(await grade(TEXT, { size: (i) => (i % 2 ? 0.5 : 0.85) }));
  expect(r.metrics.size).toBeLessThan(60);
  expect(r.advice).toContain(DIARY_ADVICE.size);
}, 60000);

test('wavy_line_flagged', async () => {
  const r = ok(await grade(TEXT, { dy: (i) => (i % 2 ? 0.17 : -0.17), size: 0.62 }));
  expect(r.metrics.line).toBeLessThan(60);
  expect(r.advice).toContain(DIARY_ADVICE.line);
}, 60000);

test('uneven_spacing_flagged', async () => {
  const r = ok(await grade(TEXT, { gap: (i) => (i % 3 === 0 ? 0.45 : 0.02) }));
  expect(r.metrics.spacing).toBeLessThan(60);
  expect(r.advice).toContain(DIARY_ADVICE.spacing);
}, 60000);

test('mismatch_not_scored', async () => {
  expect((await grade(TEXT, {}, 'きょうは')).kind).toBe('mismatch');
}, 60000);

test('unscorable_chars_skipped_but_kept_in_place', async () => {
  // 小学校で習わない漢字(磨)は、区切るが採点しない
  const r = ok(await grade('はを磨いてねました。'));
  const c = r.chars.find((x) => x.char === '磨')!;
  expect(c.score).toBeNull();
  expect(r.chars).toHaveLength(10);
}, 60000);
