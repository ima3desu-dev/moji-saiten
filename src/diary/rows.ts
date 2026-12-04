import { crop, removeSmallComponents, type BinaryImage, type GrayImage } from '../core/image';
import { inkThreshold, normalizeBackground } from '../reader/readSheet';

/** 日記のインク: 紙より少なくともこれだけ暗いこと(裏写りは 30〜50 くらい) */
export const DIARY_MIN_CONTRAST = 70;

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
  // 裏写りのうすい跡を拾わないよう、紙の明るさより DIARY_MIN_CONTRAST 以上暗いところだけをインクにする
  const sorted = [...g.data].sort((a, b) => a - b);
  const paper = sorted[sorted.length >> 1];
  const t = Math.min(inkThreshold(g), paper - DIARY_MIN_CONTRAST);
  const b: BinaryImage = { width: g.width, height: g.height, data: new Uint8Array(g.data.length) };
  for (let i = 0; i < g.data.length; i++) b.data[i] = g.data[i] < t ? 1 : 0;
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
