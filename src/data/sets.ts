export interface PracticeSet {
  id: number;
  name: string;
  /** 最大8文字 */
  chars: string[];
}

const HIRAGANA = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん';
const KANJI_G1 =
  '一右雨円王音下火花貝学気九休玉金空月犬見五口校左三山子四糸字耳七車手十出女小上森人水正生青夕石赤千川先早草足村大男竹中虫町天田土二日入年白八百文木本名目立力林六';
const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩';
const PER_SET = 8;

function chunk(s: string): string[][] {
  const chars = [...s];
  const out: string[][] = [];
  for (let i = 0; i < chars.length; i += PER_SET) out.push(chars.slice(i, i + PER_SET));
  return out;
}

export const PRACTICE_SETS: PracticeSet[] = [
  ...chunk(HIRAGANA).map((chars, i) => ({ name: `ひらがな${CIRCLED[i]}`, chars })),
  ...chunk(KANJI_G1).map((chars, i) => ({ name: `1年 漢字${CIRCLED[i]}`, chars })),
].map((s, id) => ({ id, ...s }));

export function getSet(id: number): PracticeSet | undefined {
  return PRACTICE_SETS.find((s) => s.id === id);
}

export const ALL_CHARS: string[] = [...new Set(PRACTICE_SETS.flatMap((s) => s.chars))];
