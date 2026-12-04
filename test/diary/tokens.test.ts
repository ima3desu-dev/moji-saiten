import { tokenize } from '../../src/diary/tokens';

test('removes_spaces_and_newlines', () => {
  expect(tokenize('きょうは\n こうえん　で').map((t) => t.char).join('')).toBe('きょうはこうえんで');
});

test('kinds', () => {
  const k = (s: string) => tokenize(s).map((t) => t.kind);
  expect(k('あア山')).toEqual(['full', 'full', 'full']);
  expect(k('ょッゃぁ')).toEqual(['small', 'small', 'small', 'small']);
  expect(k('、。「」!?')).toEqual(['punct', 'punct', 'punct', 'punct', 'punct', 'punct']);
  expect(k('ー')).toEqual(['full']); // のばす棒は1字分の幅
});

test('scorable', () => {
  const s = (c: string) => tokenize(c)[0].scorable;
  expect(s('が')).toBe(true); // 濁点つきのひらがな
  expect(s('ョ')).toBe(true); // 小さいカタカナ
  expect(s('ア')).toBe(true);
  expect(s('林')).toBe(true); // 1年の漢字
  expect(s('磨')).toBe(false); // 小学校で習わない漢字
  expect(s('。')).toBe(false);
  expect(s('A')).toBe(false);
});
