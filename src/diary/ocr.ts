import { boundingBox, type GrayImage } from '../core/image';
import type { DiaryEntry } from './detectEntries';
import { findRows, rowInk } from './rows';

/** 1行の画像を読んで文字にする仕組み(ブラウザでは Tesseract.js) */
export type Recognize = (row: GrayImage) => Promise<string>;

/** 文字認識に渡す余白(px) */
const PAD = 20;

/**
 * 文字認識に渡す行の画像を作る。罫線と裏写りを消したインクを、白地に黒で、
 * 書いてある範囲だけ・まわりに余白をつけて返す。字のない行は返さない。
 * (罫線や空の行をそのまま渡すと、線を字と読み違える)
 */
export function prepareOcrRows(entry: DiaryEntry): GrayImage[] {
  const out: GrayImage[] = [];
  for (const row of findRows(entry.image)) {
    const b = rowInk(entry.image, row);
    const bb = boundingBox(b);
    if (!bb) continue;
    const w = bb.w + 2 * PAD;
    const h = b.height + 2 * PAD;
    const g: GrayImage = { width: w, height: h, data: new Uint8Array(w * h).fill(255) };
    for (let y = 0; y < b.height; y++)
      for (let x = 0; x < bb.w; x++) if (b.data[y * b.width + bb.x + x]) g.data[(y + PAD) * w + x + PAD] = 0;
    out.push(g);
  }
  return out;
}

/** 日記の1日分の枠に書いてある文章を読み取る(下書き。人が確かめて直す前提) */
export async function readDiaryText(entry: DiaryEntry, recognize: Recognize): Promise<string> {
  let text = '';
  for (const row of prepareOcrRows(entry)) text += (await recognize(row)).replace(/\s/g, '');
  return text;
}
