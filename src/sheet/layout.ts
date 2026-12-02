import type { Rect } from '../core/image';

/** 用紙レイアウトの唯一の定義。単位はすべて mm、用紙の左上が原点。 */
export interface Pt {
  x: number;
  y: number;
}

export const PAGE = { w: 210, h: 297 } as const;

/** 四隅の黒い正方形。左上だけ中央 ringInner mm を白抜きにして向きを判定する。 */
export const MARKER = { size: 10, inset: 10, ringInner: 5 } as const;

const c0 = MARKER.inset + MARKER.size / 2;
export const MARKER_CENTERS: { tl: Pt; tr: Pt; br: Pt; bl: Pt } = {
  tl: { x: c0, y: c0 },
  tr: { x: PAGE.w - c0, y: c0 },
  br: { x: PAGE.w - c0, y: PAGE.h - c0 },
  bl: { x: c0, y: PAGE.h - c0 },
};

/** 上辺中央の用紙ID(15マス。並びは sheetId.ts) */
export const ID_BITS = { count: 15, size: 5, gap: 3, y: 12.5 } as const;
/** 以前の用紙の用紙ID(8マス)。すでに印刷された用紙を読むために残す */
export const LEGACY_ID_BITS = { count: 8, size: 5, gap: 3, y: 12.5 } as const;

/** col0=お手本、col1..4=練習マス */
export const GRID = { cols: 5, rows: 8, cell: 28, gapX: 2, gapY: 2, top: 36 } as const;

/** セット名の文字のベースライン位置 */
export const TITLE = { x: PAGE.w / 2, y: 30, size: 7 } as const;

function bitRect(b: { count: number; size: number; gap: number; y: number }, i: number): Rect {
  const total = b.count * b.size + (b.count - 1) * b.gap;
  const x0 = (PAGE.w - total) / 2;
  return { x: x0 + i * (b.size + b.gap), y: b.y, w: b.size, h: b.size };
}

export const idBitRect = (i: number): Rect => bitRect(ID_BITS, i);
export const legacyIdBitRect = (i: number): Rect => bitRect(LEGACY_ID_BITS, i);

export function cellRect(row: number, col: number): Rect {
  const total = GRID.cols * GRID.cell + (GRID.cols - 1) * GRID.gapX;
  const x0 = (PAGE.w - total) / 2;
  return {
    x: x0 + col * (GRID.cell + GRID.gapX),
    y: GRID.top + row * (GRID.cell + GRID.gapY),
    w: GRID.cell,
    h: GRID.cell,
  };
}
