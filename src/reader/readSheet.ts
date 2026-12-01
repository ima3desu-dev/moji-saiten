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

/** 練習マスを切り出し、補助線を消して2値化する */
export function extractCells(sheet: GrayImage, charCount: number): CellImage[] {
  const norm = normalizeBackground(sheet);
  const out: CellImage[] = [];
  for (let row = 0; row < charCount; row++) {
    for (let attempt = 0; attempt < PRACTICE_COLS; attempt++) {
      const r = cellRect(row, attempt + 1);
      const inset = C.cellInsetMm;
      const size = Math.round((r.w - 2 * inset) * K);
      const g = crop(norm, { x: (r.x + inset) * K, y: (r.y + inset) * K, w: size, h: size });
      let ink: BinaryImage = { width: g.width, height: g.height, data: new Uint8Array(g.data.length) };
      for (let i = 0; i < g.data.length; i++) ink.data[i] = g.data[i] < C.inkThreshold ? 1 : 0;
      removeGuides(ink, g, ((r.w / 2 - inset) * K) | 0);
      ink = removeSmallComponents(ink, C.minComponentPx);
      out.push({ row, attempt, ink, empty: inkCount(ink) / ink.data.length < C.emptyInkRatio });
    }
  }
  return out;
}

/**
 * マス中央の十字の補助線(既知の位置)に沿った、細くて薄いランだけを消す。
 * 濃い線は鉛筆の線として残す(補助線の上に書いた細い線を消さないため)。
 */
function removeGuides(b: BinaryImage, g: GrayImage, center: number) {
  const { width: w, height: h, data } = b;
  const light = (from: number, to: number, stride: number, base: number) => {
    for (let i = from; i <= to; i++) if (g.data[base + i * stride] < C.guideMinGray) return false;
    return true;
  };
  const band = Math.ceil(C.guideBandMm * K);
  const maxW = C.guideMaxWidthPx;
  // 縦の補助線: 各行で、帯にかかる横ランが細ければ消す
  for (let y = 0; y < h; y++) {
    let x = Math.max(0, center - band);
    while (x <= Math.min(w - 1, center + band)) {
      if (!data[y * w + x]) {
        x++;
        continue;
      }
      let a = x;
      while (a > 0 && data[y * w + a - 1]) a--;
      let e = x;
      while (e < w - 1 && data[y * w + e + 1]) e++;
      if (e - a + 1 <= maxW && light(a, e, 1, y * w)) for (let i = a; i <= e; i++) data[y * w + i] = 0;
      x = e + 1;
    }
  }
  // 横の補助線: 各列で、帯にかかる縦ランが細ければ消す
  for (let x = 0; x < w; x++) {
    let y = Math.max(0, center - band);
    while (y <= Math.min(h - 1, center + band)) {
      if (!data[y * w + x]) {
        y++;
        continue;
      }
      let a = y;
      while (a > 0 && data[(a - 1) * w + x]) a--;
      let e = y;
      while (e < h - 1 && data[(e + 1) * w + x]) e++;
      if (e - a + 1 <= maxW && light(a, e, w, x)) for (let i = a; i <= e; i++) data[i * w + x] = 0;
      y = e + 1;
    }
  }
}

/** 明るさむらを取る: 背景(インクを消してぼかしたもの)で割って 255 に揃える */
export function normalizeBackground(img: GrayImage): GrayImage {
  const { width: w, height: h } = img;
  const bg = maxFilter(img.data, w, h, C.bgMaxRadius);
  boxBlur(bg, w, h, C.bgBlurRadius);
  const out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = Math.min(255, Math.round((img.data[i] / Math.max(1, bg[i])) * 255));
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
