import { crop, resize, type BinaryImage, type GrayImage, inkCount, removeSmallComponents, type Rect } from '../core/image';
import { cellRect, idBitRect, ID_BITS, legacyIdBitRect, LEGACY_ID_BITS } from '../sheet/layout';
import { PRACTICE_COLS } from '../sheet/renderSheet';
import { decodeLegacySheetId, decodeSheetId } from '../sheet/sheetId';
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

/**
 * 用紙IDを読む。読めない・検査が合わないときは null。
 * 始まりと終わりの印がなければ、以前の用紙(8マス)として読む(セット 0〜15 だけ)。
 */
export function readSheetId(sheet: GrayImage): number | null {
  const norm = normalizeBackground(sheet);
  const dark = (r: { x: number; y: number; w: number; h: number }) => {
    const m = 0.2 * r.w;
    const c = crop(norm, { x: (r.x + m) * K, y: (r.y + m) * K, w: (r.w - 2 * m) * K, h: (r.h - 2 * m) * K });
    let sum = 0;
    for (const v of c.data) sum += v;
    return sum / c.data.length < 128;
  };
  const bits = [...Array(ID_BITS.count).keys()].map((i) => dark(idBitRect(i)));
  if (bits[0] && bits[bits.length - 1]) return decodeSheetId(bits);
  const legacy = decodeLegacySheetId([...Array(LEGACY_ID_BITS.count).keys()].map((i) => dark(legacyIdBitRect(i))));
  return legacy != null && legacy < 16 ? legacy : null;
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
  // 見つかった枠のずれ(px)。ゆがみは用紙の上でなめらかに変わるので、となりのマスのずれから探し始める
  const shift: ({ dx: number; dy: number } | null)[][] = [];
  for (let row = 0; row < charCount; row++) {
    shift.push([]);
    for (let attempt = 0; attempt < PRACTICE_COLS; attempt++) {
      const r = cellRect(row, attempt + 1);
      const inset = C.cellInsetMm;
      const size = Math.round((r.w - 2 * inset) * K);
      // 写真の中ほどはレンズのゆがみや紙のたわみで少しずれるので、印刷された枠線を探して合わせる
      const near = [shift[row][attempt - 1], shift[row - 1]?.[attempt]].filter((v): v is { dx: number; dy: number } => !!v);
      const pdx = near.length ? near.reduce((a, v) => a + v.dx, 0) / near.length : 0;
      const pdy = near.length ? near.reduce((a, v) => a + v.dy, 0) / near.length : 0;
      const loc = locateCell(norm, { x: r.x * K + pdx, y: r.y * K + pdy, w: r.w * K, h: r.h * K });
      const f = loc.rect;
      shift[row][attempt] = loc.found ? { dx: f.x - r.x * K, dy: f.y - r.y * K } : null;
      const ins = inset * K;
      let g = crop(norm, { x: f.x + ins, y: f.y + ins, w: f.w - 2 * ins, h: f.h - 2 * ins });
      if (g.width !== size || g.height !== size) g = resize(g, size, size);
      const t = inkThreshold(g);
      let ink: BinaryImage = { width: g.width, height: g.height, data: new Uint8Array(g.data.length) };
      for (let i = 0; i < g.data.length; i++) ink.data[i] = g.data[i] < t ? 1 : 0;
      ink = removeSmallComponents(ink, minPx);
      ink = removeEdgeLines(ink);
      out.push({ row, attempt, ink, empty: inkCount(ink) / ink.data.length < C.emptyInkRatio });
    }
  }
  return out;
}

/**
 * 予想の位置(px)の近くで、マスの枠線(上下・左右)を探す。
 * 向かい合う2本はマスの幅だけ離れているはずなので、その組み合わせで選ぶ
 * (となりのマスの枠線を取り違えないため)。見つからなければ予想の位置を返す。
 */
export function locateCell(img: GrayImage, exp: Rect): { rect: Rect; found: boolean } {
  const search = Math.round(C.borderSearchMm * K);
  const tol = Math.round(C.borderPairTolMm * K);
  // 行ごと(横線)・列ごと(縦線)の暗さ。マスの中ほど 60% の範囲で平均する
  const darkness = (pos: number, horizontal: boolean) => {
    const from = Math.round(horizontal ? exp.x + exp.w * 0.2 : exp.y + exp.h * 0.2);
    const to = Math.round(horizontal ? exp.x + exp.w * 0.8 : exp.y + exp.h * 0.8);
    let sum = 0;
    let n = 0;
    for (let t = from; t < to; t++) {
      const x = horizontal ? t : pos;
      const y = horizontal ? pos : t;
      if (x < 0 || y < 0 || x >= img.width || y >= img.height) continue;
      sum += 255 - img.data[y * img.width + x];
      n++;
    }
    return n ? sum / n : 0;
  };
  const profile = (center: number, horizontal: boolean) => {
    const vals: number[] = [];
    for (let d = -search - 1; d <= search + 1; d++) vals.push(darkness(Math.round(center) + d, horizontal));
    // 3画素でならす
    return vals.map((_, i) => (vals[Math.max(0, i - 1)] + vals[i] + vals[Math.min(vals.length - 1, i + 1)]) / 3).slice(1, -1);
  };
  let found = true;
  const pair = (start: number, length: number, horizontal: boolean): [number, number] => {
    const a = profile(start, horizontal);
    const b = profile(start + length, horizontal);
    let best = -1;
    let bi = 0;
    let bj = 0;
    for (let i = 0; i < a.length; i++)
      for (let j = Math.max(0, i - tol); j <= Math.min(b.length - 1, i + tol); j++) {
        const score = Math.min(a[i], b[j]);
        if (score > best) {
          best = score;
          bi = i;
          bj = j;
        }
      }
    if (best < C.borderMinDarkness) {
      found = false;
      return [start, start + length];
    }
    return [start + bi - search, start + length + bj - search];
  };
  const [top, bottom] = pair(exp.y, exp.h, true);
  const [left, right] = pair(exp.x, exp.w, false);
  return { rect: { x: left, y: top, w: right - left, h: bottom - top }, found };
}

/**
 * 切り出したマスの縁に残ってしまった枠線を消す。
 * 縁から edgeBandMm の帯の中で、インクが縁に沿って半分以上つながっていて(edgeLineMinLength)、
 * しかも薄い(平均の厚みが edgeLineMaxThickMm 以下)なら、それは枠線なので帯の中を消す。
 * 枠線は写真のゆがみで少し曲がって帯に入るので、1行ずつではなく帯全体で見る。
 */
export function removeEdgeLines(b: BinaryImage): BinaryImage {
  const { width: w, height: h } = b;
  const out = new Uint8Array(b.data);
  const band = Math.round(C.edgeBandMm * K);
  const thin = C.edgeLineMaxThickMm * K;
  // horizontal: 上下の帯(縁に沿う向き = x)、vertical: 左右の帯(縁に沿う向き = y)
  const bands: { horizontal: boolean; from: number }[] = [
    { horizontal: true, from: 0 },
    { horizontal: true, from: h - band },
    { horizontal: false, from: 0 },
    { horizontal: false, from: w - band },
  ];
  for (const { horizontal, from } of bands) {
    const along = horizontal ? w : h;
    let covered = 0;
    let ink = 0;
    for (let a = 0; a < along; a++) {
      let n = 0;
      for (let k = from; k < from + band; k++) n += horizontal ? b.data[k * w + a] : b.data[a * w + k];
      if (n) covered++;
      ink += n;
    }
    if (covered < C.edgeLineMinLength * along || ink / Math.max(1, covered) > thin) continue;
    for (let a = 0; a < along; a++)
      for (let k = from; k < from + band; k++) out[horizontal ? k * w + a : a * w + k] = 0;
  }
  return { width: w, height: h, data: out };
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
