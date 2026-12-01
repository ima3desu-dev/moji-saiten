import type { AdviceKey } from './types';

/** 子ども向けのアドバイス文言(前向きな言い方にそろえる) */
export const ADVICE_TEXT: Record<AdviceKey, string> = {
  bigger: 'もう少し 大きく 書いてみよう',
  smaller: 'マスから はみ出さないように 少し 小さく 書こう',
  left: '少し 左に よっているよ。まん中に 書こう',
  right: '少し 右に よっているよ。まん中に 書こう',
  up: '少し 上に よっているよ。まん中に 書こう',
  down: '少し 下に よっているよ。まん中に 書こう',
  taller: 'もう少し たてながに してみよう',
  wider: 'もう少し よこに ひろげてみよう',
  shape: 'お手本を よく見て、線の 長さや 向きを くらべてみよう',
  wrongChar: 'お手本と ちがう 字に なっているかも。もう一度 見てみよう',
  great: 'とても じょうず!この 調子!',
};
