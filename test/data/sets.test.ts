import { PRACTICE_SETS, GROUPS, getSet, ALL_CHARS, setsInGroup } from '../../src/data/sets';

// 文部科学省「学年別漢字配当表」(平成29年告示)の字数
const PER_GRADE = { g1: 80, g2: 160, g3: 200, g4: 202, g5: 193, g6: 191 };

test('hiragana sets', () => {
  const h = setsInGroup('hiragana');
  expect(h).toHaveLength(6);
  expect(h.flatMap((s) => s.chars).join('')).toBe(
    'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん',
  );
});

test('grade-1 kanji unchanged and ids stable for printed sheets', () => {
  // すでに印刷された用紙(セット 0〜15)が、同じセットとして読めること
  const k = setsInGroup('g1');
  expect(k.map((s) => s.id)).toEqual([6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  expect(k.flatMap((s) => s.chars).join('')).toBe(
    '一右雨円王音下火花貝学気九休玉金空月犬見五口校左三山子四糸字耳七車手十出女小上森人水正生青夕石赤千川先早草足村大男竹中虫町天田土二日入年白八百文木本名目立力林六',
  );
});

test('kanji per grade match the official table', () => {
  for (const [g, n] of Object.entries(PER_GRADE)) {
    const chars = setsInGroup(g as keyof typeof PER_GRADE).flatMap((s) => s.chars);
    expect(chars.length).toBe(n);
    expect(new Set(chars).size).toBe(n);
  }
  expect(ALL_CHARS).toHaveLength(46 + 1026);
});

test('ids are 0..n-1, each set 1..8 chars, every set in a known group', () => {
  expect(PRACTICE_SETS.map((s) => s.id)).toEqual([...Array(PRACTICE_SETS.length).keys()]);
  const keys = new Set(GROUPS.map((g) => g.key));
  for (const s of PRACTICE_SETS) {
    expect(s.chars.length).toBeGreaterThanOrEqual(1);
    expect(s.chars.length).toBeLessThanOrEqual(8);
    expect(keys.has(s.group)).toBe(true);
  }
  expect(PRACTICE_SETS.length).toBeLessThanOrEqual(512); // 用紙IDで表せる数
});

test('names and lookup', () => {
  expect(getSet(0)?.name).toBe('ひらがな 1');
  expect(getSet(6)?.name).toBe('1年 漢字 1');
  expect(getSet(15)?.name).toBe('1年 漢字 10');
  expect(setsInGroup('g6').at(-1)?.name).toBe('6年 漢字 24');
  expect(getSet(PRACTICE_SETS.length)).toBeUndefined();
  expect(GROUPS.map((g) => g.label)).toEqual(['ひらがな', '1年の 漢字', '2年の 漢字', '3年の 漢字', '4年の 漢字', '5年の 漢字', '6年の 漢字']);
});
