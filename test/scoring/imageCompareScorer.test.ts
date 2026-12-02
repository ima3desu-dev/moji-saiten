import { createImageCompareScorer } from '../../src/scoring/imageCompareScorer';
import { ADVICE_TEXT } from '../../src/scoring/advice';
import { PRACTICE_SETS } from '../../src/data/sets';
import { nodeGlyphRenderer } from '../helpers/canvasNode';
import { cellOf } from './cells';

const scorer = createImageCompareScorer(nodeGlyphRenderer);
const score = (model: string, s: Parameters<typeof cellOf>[1]) => {
  const { cell, info } = cellOf(model, s);
  return scorer.score(cell, info);
};

test('model_font_scores_high', async () => {
  const low: string[] = [];
  // 全1072字だと時間とメモリがかかりすぎるので、全セットから1字ずつ(全学年に散らばる)。
  // 全字の確認は手で行った(2〜6年: 最低88点、中央値97点)
  for (const ch of PRACTICE_SETS.map((s) => s.chars[0])) {
    const r = await score(ch, { char: ch });
    // 設計書 5.8: ていねいな字は 80〜90点台
    if (r.total < 80) low.push(`${ch}:${r.total}`);
  }
  expect(low).toEqual([]);
}, 120000);

test('small_char_advises_bigger', async () => {
  const good = await score('木', { char: '木' });
  const r = await score('木', { char: '木', scale: 0.55 });
  expect(r.sizePos).toBeLessThan(good.sizePos);
  expect(r.advice).toBe('bigger');
});

test('big_char_advises_smaller', async () => {
  expect((await score('木', { char: '木', scale: 1.3 })).advice).toBe('smaller');
});

test('offset_advises_direction', async () => {
  // マスからはみ出して切れない範囲でずらす(はみ出すと大きさも変わってしまう)
  expect((await score('木', { char: '木', dx: 0.15, scale: 0.8 })).advice).toBe('right');
  expect((await score('木', { char: '木', dx: -0.15, scale: 0.8 })).advice).toBe('left');
  expect((await score('木', { char: '木', dy: 0.15, scale: 0.8 })).advice).toBe('down');
  expect((await score('木', { char: '木', dy: -0.15, scale: 0.8 })).advice).toBe('up');
});

test('stretched_advises_taller_or_wider', async () => {
  expect((await score('口', { char: '口', sx: 1.4, scale: 0.8 })).advice).toBe('taller');
  expect((await score('口', { char: '口', sy: 1.4, scale: 0.8 })).advice).toBe('wider');
});

test('different_char_flags_wrong', async () => {
  const r = await score('山', { char: '川' });
  expect(r.wrongChar).toBe(true);
  expect(r.advice).toBe('wrongChar');
  expect((await score('山', { char: '山' })).wrongChar).toBe(false);
});

// 合成データは形(線の長さ・向き)を崩せないため、大きさ・位置・縦横比だけの崩れで見る。
// 形の崩れを含む「雑な字 50〜60点台」の確認は、実際の子どもの字で行う(設計書 5.8)。
test('messy_geometry_clearly_below_neat', async () => {
  for (const ch of ['木', 'あ', '音']) {
    const r = await score(ch, { char: ch, scale: 0.7, dx: 0.12, sx: 1.25 });
    expect(r.total).toBeGreaterThanOrEqual(55);
    expect(r.total).toBeLessThanOrEqual(78);
  }
});

test('deterministic', async () => {
  const a = await score('雨', { char: '雨', scale: 0.8, dx: 0.05 });
  const b = await score('雨', { char: '雨', scale: 0.8, dx: 0.05 });
  expect(a).toEqual(b);
});

test('floor_at_30', async () => {
  const r = await score('木', { char: '木', scale: 0.35, dx: 0.3, dy: 0.3, sx: 1.8 });
  expect(r.wrongChar).toBe(false);
  expect(r.total).toBeGreaterThanOrEqual(30);
});

test('empty_cell', async () => {
  const r = await score('木', null);
  expect(r.empty).toBe(true);
});

test('advice_text_for_every_key', () => {
  for (const k of ['bigger', 'smaller', 'left', 'right', 'up', 'down', 'taller', 'wider', 'shape', 'wrongChar', 'great'] as const)
    expect(ADVICE_TEXT[k].length).toBeGreaterThan(3);
  expect(ADVICE_TEXT.right).toContain('右');
});
