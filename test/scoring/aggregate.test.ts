import { aggregate } from '../../src/scoring/aggregate';
import type { CellResult } from '../../src/scoring/types';

const res = (total: number, advice: CellResult['advice'] = 'shape'): CellResult => ({
  empty: false, total, shape: 0, sizePos: 0, balance: 0, advice, wrongChar: false,
});
const empty: CellResult = { empty: true, total: 0, shape: 0, sizePos: 0, balance: 0, advice: 'great', wrongChar: false };

test('averages_only_filled_cells', () => {
  const r = aggregate(6, ['一'], [
    { row: 0, result: res(80, 'bigger') }, { row: 0, result: res(90, 'great') },
    { row: 0, result: empty }, { row: 0, result: empty },
  ], 'x');
  expect(r.chars[0].score).toBe(85);
  expect(r.chars[0].advice).toBe('bigger');
  expect(r.chars[0].cells).toHaveLength(4);
});

test('all_empty_char_is_null', () => {
  const r = aggregate(6, ['一', '右'], [{ row: 0, result: empty }, { row: 1, result: res(70) }], 'x');
  expect(r.chars[0].score).toBeNull();
  expect(r.chars[0].advice).toBeNull();
  expect(r.total).toBe(70);
});

test('sheet_total_is_mean_of_filled_cells', () => {
  // 文字ごとの平均(60, 90)の平均は75、マスの平均は (60 + 90 + 90 + 90) / 4 = 82.5 → 83
  const r = aggregate(6, ['一', '右'], [
    { row: 0, result: res(60) },
    { row: 1, result: res(90) }, { row: 1, result: res(90) }, { row: 1, result: res(90) },
  ], 'img');
  expect(r.total).toBe(83);
  expect(r.scorerId).toBe('img');
  expect(r.setId).toBe(6);
});

test('all_empty_sheet_total_null', () => {
  expect(aggregate(0, ['あ'], [{ row: 0, result: empty }], 'x').total).toBeNull();
});
