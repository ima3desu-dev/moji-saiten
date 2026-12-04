import { binarize, boundingBox, crop, inkCount, type BinaryImage, type Rect } from '../core/image';
import { READER_CONFIG } from '../reader/config';
import { SHEET_PX_PER_MM } from '../reader/detectSheet';
import type { GlyphRenderer } from '../scoring/glyph';
import type { AdviceKey, Scorer } from '../scoring/types';
import type { DiaryEntry } from './detectEntries';
import { findRows, rowInk, rowInkOrigin } from './rows';
import { segment } from './segment';
import { tokenize } from './tokens';

export interface DiaryChar {
  char: string;
  /** 枠の画像の中での、その字の範囲(行の高さいっぱい) */
  rect: Rect;
  /** 採点できない字(記号・習わない漢字)や、インクがない字は null */
  score: number | null;
  advice: AdviceKey | null;
  /** 切り出した字(結果の画面で見せる) */
  ink: BinaryImage | null;
}

export interface DiaryMetrics {
  /** 字の大きさがそろっているか(0〜100) */
  size: number;
  /** 行にそってまっすぐ書けているか(0〜100) */
  line: number;
  /** 字と字の間が、そろっているか(0〜100。比べられる字が少ないときは null) */
  spacing: number | null;
}

export interface DiaryResult {
  total: number | null;
  chars: DiaryChar[];
  metrics: DiaryMetrics;
  /** 日記ならではのアドバイス(低いものから) */
  advice: string[];
}

export type DiaryGrade = { kind: 'ok'; result: DiaryResult } | { kind: 'mismatch' } | { kind: 'empty' };

export const DIARY_ADVICE = {
  size: '字の 大きさを そろえて 書こう',
  line: '行に そって、まっすぐ ならべて 書こう',
  spacing: '字と 字の 間を そろえよう',
} as const;

export const DIARY_CONFIG = {
  /** 大きさ: お手本との比のばらつき(変動係数)が cv0 以下で満点、cv1 以上で0点 */
  sizeCv0: 0.1,
  sizeCv1: 0.32,
  /** 行: 字の上下のずれ(行の高さに対する標準偏差)が d0 以下で満点、d1 以上で0点 */
  lineSd0: 0.035,
  lineSd1: 0.13,
  /** 字の間: すきま(行の高さに対する標準偏差)が g0 以下で満点、g1 以上で0点 */
  gapSd0: 0.06,
  gapSd1: 0.25,
  /** これより低い見方にアドバイスを出す */
  adviceBelow: 70,
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const sd = (xs: number[]) => {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
};
const level = (v: number, good: number, bad: number) => Math.round(100 * clamp01(1 - (v - good) / (bad - good)));

/** 日記の1日分の枠を、入力した文章をもとに採点する */
export async function gradeDiaryEntry(entry: DiaryEntry, text: string, scorer: Scorer, glyphs?: GlyphRenderer): Promise<DiaryGrade> {
  const tokens = tokenize(text);
  const rows = findRows(entry.image);
  const inks = rows.map((r) => rowInk(entry.image, r));
  if (inks.every((b) => inkCount(b) === 0)) return { kind: 'empty' };
  const seg = segment(inks, tokens);
  if (!seg.ok) return { kind: 'mismatch' };

  const inset = Math.round(READER_CONFIG.cellInsetMm * SHEET_PX_PER_MM);
  const chars: DiaryChar[] = [];
  const sizeRatios: number[] = [];
  const offsets: number[] = [];
  /** 行ごとの、記号でない字のインクの左右(すきまを測る) */
  const inkSpans: { row: number; x0: number; x1: number; punctBefore: boolean }[] = [];
  let punctSeen = false;

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const box = seg.boxes[i];
    const b = inks[box.row];
    const S = b.height;
    const origin = rowInkOrigin(entry.image, rows[box.row]);
    const rect = { x: origin.x + box.x0, y: rows[box.row].y0, w: box.x1 - box.x0, h: rows[box.row].y1 - rows[box.row].y0 };
    // その字の範囲のインクだけを取り出す
    const masked: BinaryImage = { width: b.width, height: S, data: new Uint8Array(b.data.length) };
    for (let y = 0; y < S; y++) for (let x = box.x0; x < box.x1; x++) masked.data[y * b.width + x] = b.data[y * b.width + x];
    const bb = boundingBox(masked);
    if (t.kind === 'punct') {
      punctSeen = true;
      chars.push({ char: t.char, rect, score: null, advice: null, ink: null });
      continue;
    }
    if (bb) {
      inkSpans.push({ row: box.row, x0: bb.x, x1: bb.x + bb.w, punctBefore: punctSeen });
      punctSeen = false;
    }
    if (!t.scorable || !bb) {
      chars.push({ char: t.char, rect, score: null, advice: null, ink: null });
      continue;
    }
    // 行の高さの正方形を「マス」にして、字の中心が真ん中に来るように切り出す
    const cx = Math.round(bb.x + bb.w / 2);
    const cellRect = { x: cx - Math.floor(S / 2), y: 0, w: S, h: S };
    const cell: BinaryImage = { width: S, height: S, data: new Uint8Array(S * S) };
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const sx = cellRect.x + x;
        if (sx >= box.x0 && sx < box.x1 && sx >= 0 && sx < b.width) cell.data[y * S + x] = masked.data[y * b.width + sx];
      }
    const r = await scorer.score({ row: box.row, attempt: 0, ink: cell, empty: false }, { char: t.char, setId: -1, row: box.row });
    chars.push({ char: t.char, rect, score: r.total, advice: r.advice, ink: cell });

    // 日記の見方のために、お手本の字の大きさ・上下の位置と比べる
    if (glyphs) {
      const ref = binarize(crop(glyphs.render(t.char, S + 2 * inset), { x: inset, y: inset, w: S, h: S }), 128);
      const rb = boundingBox(ref);
      if (rb && t.kind === 'full') {
        sizeRatios.push(Math.max(bb.w, bb.h) / Math.max(rb.w, rb.h));
        offsets.push((bb.y + bb.h / 2 - (rb.y + rb.h / 2)) / S);
      }
    }
  }

  const scored = chars.filter((c) => c.score !== null).map((c) => c.score!);
  const h = mean(inks.map((b) => b.height));
  const gaps: number[] = [];
  for (let i = 1; i < inkSpans.length; i++) {
    const a = inkSpans[i - 1];
    const c = inkSpans[i];
    if (a.row === c.row && !c.punctBefore) gaps.push((c.x0 - a.x1) / h);
  }
  const C = DIARY_CONFIG;
  const metrics: DiaryMetrics = {
    size: sizeRatios.length >= 3 ? level(sd(sizeRatios) / mean(sizeRatios), C.sizeCv0, C.sizeCv1) : 100,
    line: offsets.length >= 3 ? level(sd(offsets), C.lineSd0, C.lineSd1) : 100,
    spacing: gaps.length >= 3 ? level(sd(gaps), C.gapSd0, C.gapSd1) : null,
  };
  const advice = (['size', 'line', 'spacing'] as const)
    .filter((k) => metrics[k] !== null && metrics[k]! < C.adviceBelow)
    .sort((a, b) => metrics[a]! - metrics[b]!)
    .map((k) => DIARY_ADVICE[k]);
  return {
    kind: 'ok',
    result: { total: scored.length ? Math.round(mean(scored)) : null, chars, metrics, advice },
  };
}
