/** 濃淡画像。0=黒, 255=白 */
export interface GrayImage {
  width: number;
  height: number;
  data: Uint8Array;
}

/** 2値画像。1=インク, 0=背景 */
export interface BinaryImage {
  width: number;
  height: number;
  data: Uint8Array;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function createGray(w: number, h: number, fill = 255): GrayImage {
  const data = new Uint8Array(w * h);
  data.fill(fill);
  return { width: w, height: h, data };
}

export function createBinary(w: number, h: number): BinaryImage {
  return { width: w, height: h, data: new Uint8Array(w * h) };
}

export function rgbaToGray(rgba: Uint8ClampedArray, w: number, h: number): GrayImage {
  const out = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < out.length; i++, j += 4) {
    out[i] = Math.round(0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2]);
  }
  return { width: w, height: h, data: out };
}

export function crop(img: GrayImage, r: Rect): GrayImage {
  const x0 = Math.max(0, Math.round(r.x));
  const y0 = Math.max(0, Math.round(r.y));
  const w = Math.max(0, Math.min(img.width - x0, Math.round(r.w)));
  const h = Math.max(0, Math.min(img.height - y0, Math.round(r.h)));
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    out.set(img.data.subarray((y0 + y) * img.width + x0, (y0 + y) * img.width + x0 + w), y * w);
  }
  return { width: w, height: h, data: out };
}

/** 双線形補間で拡大縮小する */
export function resize(img: GrayImage, w: number, h: number): GrayImage {
  const out = new Uint8Array(w * h);
  const sx = img.width / w;
  const sy = img.height / h;
  for (let y = 0; y < h; y++) {
    const fy = Math.min(img.height - 1, Math.max(0, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(img.height - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(img.width - 1, Math.max(0, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(img.width - 1, x0 + 1);
      const tx = fx - x0;
      const a = img.data[y0 * img.width + x0];
      const b = img.data[y0 * img.width + x1];
      const c = img.data[y1 * img.width + x0];
      const d = img.data[y1 * img.width + x1];
      out[y * w + x] = Math.round((a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty);
    }
  }
  return { width: w, height: h, data: out };
}

/** 大津の方法でしきい値を求める。返り値 t で「値 < t」をインクとする */
export function otsuThreshold(img: GrayImage): number {
  const hist = new Array<number>(256).fill(0);
  for (const v of img.data) hist[v]++;
  const total = img.data.length;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let bestT = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      bestT = t + 1;
    }
  }
  return bestT;
}

export function binarize(img: GrayImage, threshold: number): BinaryImage {
  const out = new Uint8Array(img.data.length);
  for (let i = 0; i < out.length; i++) out[i] = img.data[i] < threshold ? 1 : 0;
  return { width: img.width, height: img.height, data: out };
}

export function inkCount(b: BinaryImage): number {
  let n = 0;
  for (const v of b.data) n += v;
  return n;
}

export function boundingBox(b: BinaryImage): Rect | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < b.height; y++) {
    for (let x = 0; x < b.width; x++) {
      if (b.data[y * b.width + x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

/** 8連結で minPixels 未満の塊を消す */
export function removeSmallComponents(b: BinaryImage, minPixels: number): BinaryImage {
  const { width: w, height: h } = b;
  const out = new Uint8Array(b.data);
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const comp: number[] = [];
  for (let start = 0; start < out.length; start++) {
    if (!out[start] || seen[start]) continue;
    comp.length = 0;
    stack.push(start);
    seen[start] = 1;
    while (stack.length) {
      const p = stack.pop()!;
      comp.push(p);
      const px = p % w;
      const py = (p - px) / w;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = py + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = px + dx;
          if (nx < 0 || nx >= w) continue;
          const q = ny * w + nx;
          if (out[q] && !seen[q]) {
            seen[q] = 1;
            stack.push(q);
          }
        }
      }
    }
    if (comp.length < minPixels) for (const p of comp) out[p] = 0;
  }
  return { width: w, height: h, data: out };
}
