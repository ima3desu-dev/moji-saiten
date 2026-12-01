import { crop, type BinaryImage, type GrayImage, inkCount, removeSmallComponents } from '../core/image';
import { cellRect, idBitRect, ID_BITS } from '../sheet/layout';
import { PRACTICE_COLS } from '../sheet/renderSheet';
import { decodeSheetId } from '../sheet/sheetId';
import { READER_CONFIG as C } from './config';
import { SHEET_PX_PER_MM as K } from './detectSheet';

export interface CellImage {
  row: number;
  /** 0..3 */
  attempt: number;
  /** マスの内側(枠から cellInsetMm 内側)の2値画像。正方形 */
  ink: BinaryImage;
  empty: boolean;
}

/** 用紙IDを読む。読めない・チェックサム不一致なら null */
export function readSheetId(sheet: GrayImage): number | null {
  const norm = normalizeBackground(sheet);
  const bits: boolean[] = [];
  for (let i = 0; i < ID_BITS.count; i++) {
    const r = idBitRect(i);
    const m = 0.2 * r.w;
    const c = crop(norm, { x: (r.x + m) * K, y: (r.y + m) * K, w: (r.w - 2 * m) * K, h: (r.h - 2 * m) * K });
    let sum = 0;
    for (const v of c.data) sum += v;
    bits.push(sum / c.data.length < 128);
  }
  return decodeSheetId(bits);
}

/**
 * 練習マスを切り出して2値化する。
 * しきい値はマスごとに、背景の明るさとノイズの大きさから決める(薄い鉛筆の線も拾うため)。
 * 中央の補助線は小さな点の並びなので、小さな塊を消す処理で一緒に消える。
 */
export function extractCells(sheet: GrayImage, charCount: number): CellImage[] {
  const norm = normalizeBackground(sheet);
  const minPx = Math.round(C.minComponentMm2 * K * K);
  const out: CellImage[] = [];
  for (let row = 0; row < charCount; row++) {
    for (let attempt = 0; attempt < PRACTICE_COLS; attempt++) {
      const r = cellRect(row, attempt + 1);
      const inset = C.cellInsetMm;
      const size = Math.round((r.w - 2 * inset) * K);
      const g = crop(norm, { x: (r.x + inset) * K, y: (r.y + inset) * K, w: size, h: size });
      const t = inkThreshold(g);
      let ink: BinaryImage = { width: g.width, height: g.height, data: new Uint8Array(g.data.length) };
      for (let i = 0; i < g.data.length; i++) ink.data[i] = g.data[i] < t ? 1 : 0;
      ink = removeSmallComponents(ink, minPx);
      out.push({ row, attempt, ink, empty: inkCount(ink) / ink.data.length < C.emptyInkRatio });
    }
  }
  return out;
}

/** マスの背景(中央値)とノイズ(MAD)から、インクのしきい値を決める */
export function inkThreshold(g: GrayImage): number {
  const hist = new Array<number>(256).fill(0);
  for (const v of g.data) hist[v]++;
  const pct = (p: number) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) if ((acc += hist[v]) >= p * g.data.length) return v;
    return 255;
  };
  const median = pct(0.5);
  // 背景側(中央値より明るい側)の広がりからノイズを見積もる(インクの影響を受けにくい)
  const noise = Math.max(0, pct(0.84) - median, median - pct(0.3));
  return Math.min(C.inkThresholdMax, median - Math.max(C.minContrast, C.noiseK * noise));
}

/** 明るさむらを取る: 背景(インクを消してぼかしたもの)で割って 255 に揃える。背景は低い解像度で求める */
export function normalizeBackground(img: GrayImage): GrayImage {
  const { width: w, height: h } = img;
  const sc = C.bgScale;
  const sw = Math.ceil(w / sc);
  const sh = Math.ceil(h / sc);
  // ブロックごとの最大値で縮小(細いインクは消える)
  const small = new Uint8Array(sw * sh);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = ((y / sc) | 0) * sw + ((x / sc) | 0);
      if (img.data[y * w + x] > small[i]) small[i] = img.data[y * w + x];
    }
  const bg = maxFilter(small, sw, sh, Math.max(1, Math.round((C.bgMaxRadiusMm * K) / sc)));
  boxBlur(bg, sw, sh, Math.max(1, Math.round((C.bgBlurRadiusMm * K) / sc)));
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(sh - 1, Math.max(0, (y + 0.5) / sc - 0.5));
    const y0 = fy | 0;
    const y1 = Math.min(sh - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(sw - 1, Math.max(0, (x + 0.5) / sc - 0.5));
      const x0 = fx | 0;
      const x1 = Math.min(sw - 1, x0 + 1);
      const tx = fx - x0;
      const b =
        (bg[y0 * sw + x0] * (1 - tx) + bg[y0 * sw + x1] * tx) * (1 - ty) + (bg[y1 * sw + x0] * (1 - tx) + bg[y1 * sw + x1] * tx) * ty;
      out[y * w + x] = Math.min(255, Math.round((img.data[y * w + x] / Math.max(1, b)) * 255));
    }
  }
  return { width: w, height: h, data: out };
}

function maxFilter(src: Uint8Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) if (src[y * w + k] > m) m = src[y * w + k];
      tmp[y * w + x] = m;
    }
  for (let x = 0; x < w; x++)
    for (let y = 0; y < h; y++) {
      let m = 0;
      for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) if (tmp[k * w + x] > m) m = tmp[k * w + x];
      out[y * w + x] = m;
    }
  return out;
}

function boxBlur(a: Float32Array, w: number, h: number, r: number) {
  const tmp = new Float32Array(a.length);
  for (let y = 0; y < h; y++) {
    let acc = 0;
    for (let x = -r; x <= r; x++) acc += a[y * w + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = acc / (2 * r + 1);
      acc += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      a[y * w + x] = acc / (2 * r + 1);
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
}
