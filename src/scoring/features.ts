import { boundingBox, createBinary, type BinaryImage, type Rect } from '../core/image';
import type { Pt } from '../sheet/layout';

export interface Features {
  bbox: Rect;
  /** マス(画像)の一辺 */
  cellSize: number;
  centroid: Pt;
  /** 幅 / 高さ */
  aspect: number;
  /** 外接矩形を4分割した TL, TR, BL, BR のインクの割合(合計1) */
  quadrantInk: [number, number, number, number];
}

export function computeFeatures(b: BinaryImage): Features | null {
  const bbox = boundingBox(b);
  if (!bbox) return null;
  let n = 0;
  let sx = 0;
  let sy = 0;
  const q: [number, number, number, number] = [0, 0, 0, 0];
  const mx = bbox.x + bbox.w / 2;
  const my = bbox.y + bbox.h / 2;
  for (let y = bbox.y; y < bbox.y + bbox.h; y++)
    for (let x = bbox.x; x < bbox.x + bbox.w; x++) {
      if (!b.data[y * b.width + x]) continue;
      n++;
      sx += x;
      sy += y;
      q[(y + 0.5 < my ? 0 : 2) + (x + 0.5 < mx ? 0 : 1)]++;
    }
  return {
    bbox,
    cellSize: b.width,
    centroid: { x: sx / n, y: sy / n },
    aspect: bbox.w / bbox.h,
    quadrantInk: q.map((v) => v / n) as [number, number, number, number],
  };
}

/** 外接矩形を、縦横比を保って size×size の中央に収める(最近傍) */
export function normalizeToBox(b: BinaryImage, size: number): BinaryImage {
  const out = createBinary(size, size);
  const bb = boundingBox(b);
  if (!bb) return out;
  const s = (size - 1) / Math.max(bb.w, bb.h);
  const ox = (size - bb.w * s) / 2;
  const oy = (size - bb.h * s) / 2;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = Math.floor(bb.x + (x - ox) / s);
      const v = Math.floor(bb.y + (y - oy) / s);
      if (u >= bb.x && v >= bb.y && u < bb.x + bb.w && v < bb.y + bb.h) out.data[y * size + x] = b.data[v * b.width + u];
    }
  return out;
}

/** Zhang-Suen の細線化 */
export function skeletonize(b: BinaryImage): BinaryImage {
  const { width: w, height: h } = b;
  const d = new Uint8Array(b.data);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x]);
  let changed = true;
  const del: number[] = [];
  while (changed) {
    changed = false;
    for (let step = 0; step < 2; step++) {
      del.length = 0;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          if (!d[y * w + x]) continue;
          const p = [at(x, y - 1), at(x + 1, y - 1), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1), at(x - 1, y + 1), at(x - 1, y), at(x - 1, y - 1)];
          const nb = p.reduce((s, v) => s + v, 0);
          if (nb < 2 || nb > 6) continue;
          let trans = 0;
          for (let i = 0; i < 8; i++) if (!p[i] && p[(i + 1) % 8]) trans++;
          if (trans !== 1) continue;
          if (step === 0 ? p[0] * p[2] * p[4] || p[2] * p[4] * p[6] : p[0] * p[2] * p[6] || p[0] * p[4] * p[6]) continue;
          del.push(y * w + x);
        }
      if (del.length) changed = true;
      for (const i of del) d[i] = 0;
    }
  }
  return { width: w, height: h, data: d };
}

/** 双方向の平均最近傍距離(px)。片方だけ空なら対角線の長さ */
export function chamferDistance(a: BinaryImage, b: BinaryImage): number {
  const na = countOn(a);
  const nb = countOn(b);
  if (!na && !nb) return 0;
  if (!na || !nb) return Math.hypot(a.width, a.height);
  const da = distanceTransform(a);
  const db = distanceTransform(b);
  let sab = 0;
  let sba = 0;
  for (let i = 0; i < a.data.length; i++) {
    if (a.data[i]) sab += db[i];
    if (b.data[i]) sba += da[i];
  }
  return (sab / na + sba / nb) / 2;
}

function countOn(b: BinaryImage) {
  let n = 0;
  for (const v of b.data) n += v;
  return n;
}

/** 各画素から最も近いインクまでのユークリッド距離(Felzenszwalb の方法) */
export function distanceTransform(b: BinaryImage): Float64Array {
  const { width: w, height: h } = b;
  const INF = 1e12;
  const f = new Float64Array(w * h);
  for (let i = 0; i < f.length; i++) f[i] = b.data[i] ? 0 : INF;
  const n = Math.max(w, h);
  const tmp = new Float64Array(n);
  const res = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const dt1 = (len: number) => {
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < len; q++) {
      let s = (tmp[q] + q * q - (tmp[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = (tmp[q] + q * q - (tmp[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (z[k + 1] < q) k++;
      res[q] = (q - v[k]) ** 2 + tmp[v[k]];
    }
  };
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) tmp[y] = f[y * w + x];
    dt1(h);
    for (let y = 0; y < h; y++) f[y * w + x] = res[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) tmp[x] = f[y * w + x];
    dt1(w);
    for (let x = 0; x < w; x++) f[y * w + x] = Math.sqrt(res[x]);
  }
  return f;
}

/**
 * frame の範囲を、縦横比 aspect(幅/高さ)の長方形として size×size の中央に写す(前方写像)。
 * 細線を縮小しても途切れないよう、インクの画素を1つずつ写す。
 */
export function projectToBox(b: BinaryImage, frame: Rect, size: number, aspect: number): BinaryImage {
  const out = createBinary(size, size);
  const tw = aspect >= 1 ? size - 1 : (size - 1) * aspect;
  const th = aspect >= 1 ? (size - 1) / aspect : size - 1;
  const ox = (size - 1 - tw) / 2;
  const oy = (size - 1 - th) / 2;
  const sx = tw / Math.max(1, frame.w - 1);
  const sy = th / Math.max(1, frame.h - 1);
  for (let y = frame.y; y < frame.y + frame.h; y++)
    for (let x = frame.x; x < frame.x + frame.w; x++) {
      if (!b.data[y * b.width + x]) continue;
      const u = Math.round(ox + (x - frame.x) * sx);
      const v = Math.round(oy + (y - frame.y) * sy);
      out.data[v * size + u] = 1;
    }
  return out;
}

/** 正方形の近傍で太らせる(半径 r) */
export function dilate(b: BinaryImage, r: number): BinaryImage {
  const { width: w, height: h } = b;
  const tmp = new Uint8Array(w * h);
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!b.data[y * w + x]) continue;
      for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) tmp[y * w + k] = 1;
    }
  for (let x = 0; x < w; x++)
    for (let y = 0; y < h; y++) {
      if (!tmp[y * w + x]) continue;
      for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) out[k * w + x] = 1;
    }
  return { width: w, height: h, data: out };
}
