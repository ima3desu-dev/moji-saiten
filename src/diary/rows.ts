import { crop, removeSmallComponents, type BinaryImage, type GrayImage } from '../core/image';
import { normalizeBackground } from '../reader/readSheet';

/**
 * 日記のインクの見つけ方(ブラックハット)。半径は補正後の枠の高さ 480px に対して。
 * 実際の日記の写真で、鉛筆の行は 16,000〜20,000 画素、何も書いていない行(裏写りのみ)は 100 画素以下だった値。
 */
export const DIARY_INK = { radius: 6, threshold: 35 };

/** 明るさの最大値・最小値フィルタ(正方形、半径 r) */
function minMaxFilter(src: Float32Array, w: number, h: number, r: number, takeMax: boolean): Float32Array {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let m = src[y * w + x];
      for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) {
        const v = src[y * w + k];
        if (takeMax ? v > m : v < m) m = v;
      }
      tmp[y * w + x] = m;
    }
  for (let x = 0; x < w; x++)
    for (let y = 0; y < h; y++) {
      let m = tmp[y * w + x];
      for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) {
        const v = tmp[k * w + x];
        if (takeMax ? v > m : v < m) m = v;
      }
      out[y * w + x] = m;
    }
  return out;
}

/** ブラックハット: 細くて濃い線ほど大きな値になる */
export function blackhat(g: GrayImage, r: number): Float32Array {
  const src = Float32Array.from(g.data);
  const closed = minMaxFilter(minMaxFilter(src, g.width, g.height, r, true), g.width, g.height, r, false);
  for (let i = 0; i < closed.length; i++) closed[i] -= src[i];
  return closed;
}

/** 行の左右から切り落とす幅(枠の縦の線を入れないため)。枠の幅に対する割合 */
export const ROW_SIDE_MARGIN = 0.012;
export const rowSideMargin = (entryWidth: number) => Math.round(entryWidth * ROW_SIDE_MARGIN);

export interface Row {
  y0: number;
  y1: number;
}

/** 横いっぱいの線の濃さ(行ごと)。字は横に短いので、ほとんど効かない */
function lineProfile(img: GrayImage): number[] {
  const out: number[] = [];
  for (let y = 0; y < img.height; y++) {
    let s = 0;
    let n = 0;
    for (let x = Math.round(img.width * 0.05); x < img.width * 0.95; x += 2) {
      s += 255 - img.data[y * img.width + x];
      n++;
    }
    out.push(s / n);
  }
  // 3行でならす
  return out.map((_, i) => (out[Math.max(0, i - 1)] + out[i] + out[Math.min(out.length - 1, i + 1)]) / 3);
}

const peakIn = (p: number[], from: number, to: number) => {
  let best = Math.round(from);
  for (let y = Math.round(from); y < Math.min(p.length, Math.round(to)); y++) if (p[y] > p[best]) best = y;
  return best;
};

/** 日付欄の下の線と2本の点線から、書く欄の3行を見つける(上から順) */
export function findRows(entry: GrayImage): Row[] {
  const H = entry.height;
  const p = lineProfile(entry);
  const header = peakIn(p, H * 0.08, H * 0.3);
  const d1 = peakIn(p, H * 0.35, H * 0.56);
  const d2 = peakIn(p, H * 0.62, H * 0.84);
  return [
    { y0: header, y1: d1 },
    { y0: d1, y1: d2 },
    { y0: d2, y1: H },
  ];
}

/**
 * 1行の中のインク(2値)。行の上下の罫線の近くは、細い横線として残らないように消す。
 * 返す画像の高さは行の高さ、幅は枠の幅。
 */
/** rowInk が返す画像の左上が、枠の画像のどこにあたるか */
export function rowInkOrigin(entry: GrayImage, row: Row): { x: number; y: number } {
  return { x: rowSideMargin(entry.width), y: row.y0 + rowMargin(row) };
}
const rowMargin = (row: Row) => Math.max(3, Math.round((row.y1 - row.y0) * 0.06));

export function rowInk(entry: GrayImage, row: Row): BinaryImage {
  const margin = rowMargin(row);
  const x0 = rowSideMargin(entry.width);
  const g = normalizeBackground(crop(entry, { x: x0, y: row.y0 + margin, w: entry.width - 2 * x0, h: row.y1 - row.y0 - 2 * margin }));
  // 細くて濃い線(鉛筆の字)だけを取り出す(ブラックハット: 閉じた画像 − 元の画像)。
  // 実際の鉛筆は紙より 40〜60 しか暗くないことがあり、明るさだけでは裏写りと区別できない。
  // 裏写りはにじんで太くやわらかいので、細い線のとがり方で分ける。
  const bh = blackhat(g, DIARY_INK.radius);
  const b: BinaryImage = { width: g.width, height: g.height, data: new Uint8Array(g.data.length) };
  for (let i = 0; i < g.data.length; i++) b.data[i] = bh[i] > DIARY_INK.threshold ? 1 : 0;
  const cleaned = removeSmallComponents(b, Math.max(6, Math.round((row.y1 - row.y0) * 0.1)));
  return removeLongFlat(cleaned);
}

/** 罫線と、枠の縦の線の残りを消す */
function removeLongFlat(b: BinaryImage): BinaryImage {
  const { width: w, height: h } = b;
  const out = new Uint8Array(b.data);
  const seen = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) {
    if (!out[i] || seen[i]) continue;
    const comp: number[] = [];
    const stack = [i];
    seen[i] = 1;
    let minX = w, maxX = 0, minY = h, maxY = 0;
    while (stack.length) {
      const p = stack.pop()!;
      comp.push(p);
      const px = p % w, py = (p - px) / w;
      minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = px + dx, ny = py + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx;
          if (out[q] && !seen[q]) {
            seen[q] = 1;
            stack.push(q);
          }
        }
    }
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    // 横に長くて平たい塊(罫線の残り)
    // (字の横の線は行の高さより短いので、それより長くて薄いものは罫線とみなす)
    const ruled = bw > h * 1.2 && bh < h * 0.12;
    // 左右の端にある、細くて縦に長い塊(枠の縦の線の残り)
    const edge = (minX < w * 0.02 || maxX > w * 0.98) && bw <= h * 0.15 && bh >= h * 0.6;
    if (ruled || edge) for (const p of comp) out[p] = 0;
  }
  return { width: w, height: h, data: out };
}
