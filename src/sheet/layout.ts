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

/** 上辺中央の用紙ID。左から bit7..bit0。 */
export const ID_BITS = { count: 8, size: 5, gap: 3, y: 12.5 } as const;

/** col0=お手本、col1..4=練習マス */
export const GRID = { cols: 5, rows: 8, cell: 28, gapX: 2, gapY: 2, top: 36 } as const;

/** セット名の文字のベースライン位置 */
export const TITLE = { x: PAGE.w / 2, y: 30, size: 7 } as const;

export function idBitRect(i: number): Rect {
  const total = ID_BITS.count * ID_BITS.size + (ID_BITS.count - 1) * ID_BITS.gap;
  const x0 = (PAGE.w - total) / 2;
  return { x: x0 + i * (ID_BITS.size + ID_BITS.gap), y: ID_BITS.y, w: ID_BITS.size, h: ID_BITS.size };
}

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
