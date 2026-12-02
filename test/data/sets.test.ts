import { PRACTICE_SETS, getSet, ALL_CHARS } from '../../src/data/sets';

test('hiragana sets', () => {
  const h = PRACTICE_SETS.filter((s) => s.id < 6);
  expect(h).toHaveLength(6);
  expect(h.flatMap((s) => s.chars).join('')).toBe(
    'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん',
  );
});

test('grade-1 kanji sets', () => {
  const k = PRACTICE_SETS.filter((s) => s.id >= 6);
  expect(k).toHaveLength(10);
  expect(new Set(k.flatMap((s) => s.chars)).size).toBe(80);
  expect(k.flatMap((s) => s.chars).join('')).toBe(
    '一右雨円王音下火花貝学気九休玉金空月犬見五口校左三山子四糸字耳七車手十出女小上森人水正生青夕石赤千川先早草足村大男竹中虫町天田土二日入年白八百文木本名目立力林六',
  );
});

test('ids 0..15 unique, each set 1..8 chars', () => {
  expect(PRACTICE_SETS.map((s) => s.id)).toEqual([...Array(16).keys()]);
  for (const s of PRACTICE_SETS) {
    expect(s.chars.length).toBeGreaterThanOrEqual(1);
    expect(s.chars.length).toBeLessThanOrEqual(8);
  }
});

test('names and lookup', () => {
  expect(getSet(0)?.name).toBe('ひらがな①');
  expect(getSet(6)?.name).toBe('1年 漢字①');
  expect(getSet(15)?.name).toBe('1年 漢字⑩');
  expect(getSet(16)).toBeUndefined();
  expect(ALL_CHARS).toHaveLength(126);
});
