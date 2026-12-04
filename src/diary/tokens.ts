import { ALL_CHARS } from '../data/sets';

/** 字の幅の目安: full = 漢字・かな(行の高さくらい)、small = 小さいかな・英数字、punct = 句読点・記号 */
export type TokenKind = 'full' | 'small' | 'punct';

export interface Token {
  char: string;
  kind: TokenKind;
  /** お手本と比べて採点できる字か(ひらがな・カタカナ全部と、小学校で習う漢字) */
  scorable: boolean;
}

const SMALL_KANA = new Set([...'ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶ']);
const PUNCT = new Set([...'、。,.，．「」『』()（）!?！？・…‥〜~:：;；"\'”“’‘']);
const KANJI = new Set(ALL_CHARS.filter((c) => /\p{Script=Han}/u.test(c)));

const isHiragana = (c: string) => c >= 'ぁ' && c <= 'ゖ';
const isKatakana = (c: string) => (c >= 'ァ' && c <= 'ヺ') || c === 'ー';

/** 入力した日記の文章を、1字ずつに分ける(空白・改行は除く) */
export function tokenize(text: string): Token[] {
  return [...text.normalize('NFC')]
    .filter((c) => !/\s/u.test(c))
    .map((char) => {
      const kana = isHiragana(char) || isKatakana(char);
      const kind: TokenKind = SMALL_KANA.has(char)
        ? 'small'
        : PUNCT.has(char)
          ? 'punct'
          : kana || /\p{Script=Han}/u.test(char)
            ? 'full'
            : 'small';
      return { char, kind, scorable: kana || KANJI.has(char) };
    });
}
