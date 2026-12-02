import { rgbaToGray, type GrayImage } from '../../src/core/image';
import type { PracticeSet } from '../../src/data/sets';
import { cellRect } from '../../src/sheet/layout';
import { MODEL_SCALE, renderSheetSvg } from '../../src/sheet/renderSheet';
import { createCanvas, type Canvas, type SKRSContext2D } from '@napi-rs/canvas';
import { svgCanvas } from './canvasNode';

/** 合成の「手書き」1文字 */
export interface Stroke {
  char: string;
  /** 0.75(お手本)基準の倍率 */
  scale?: number;
  /** マス幅に対するずれ(右・下が正) */
  dx?: number;
  dy?: number;
  /** 横・縦の伸縮 */
  sx?: number;
  sy?: number;
  weight?: 400 | 600;
  /** 線の濃さ 0..255(既定 60) */
  gray?: number;
}

// 用紙SVGの読み込みはネイティブのメモリを解放しないので、同じ用紙は1回だけラスタ化して使い回す
const baseCache = new Map<string, GrayImage>();
function baseSheet(set: PracticeSet, pxPerMm: number): GrayImage {
  const svg = renderSheetSvg(set);
  const key = `${pxPerMm}:${svg}`;
  let base = baseCache.get(key);
  if (!base) {
    const { canvas, ctx } = svgCanvas(svg, pxPerMm);
    base = rgbaToGray(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
    baseCache.set(key, base);
  }
  return { width: base.width, height: base.height, data: new Uint8Array(base.data) };
}

// マスに書く字は、マスの2倍の大きさの小さな canvas(使い回し)に描いてから、用紙に重ねる
const cellCanvases = new Map<number, Canvas>();
function drawInCell(
  out: GrayImage,
  row: number,
  attempt: number,
  pxPerMm: number,
  draw: (ctx: SKRSContext2D, cell: { x: number; y: number; w: number; h: number }) => void,
) {
  const r = cellRect(row, attempt + 1);
  const size = Math.round(r.w * pxPerMm * 2);
  let canvas = cellCanvases.get(size);
  if (!canvas) {
    canvas = createCanvas(size, size);
    cellCanvases.set(size, canvas);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size, size);
  // 小さな canvas の左上 = マスの左上から、マス半分だけ左上
  const ox = Math.round((r.x - r.w / 2) * pxPerMm);
  const oy = Math.round((r.y - r.h / 2) * pxPerMm);
  ctx.save();
  ctx.translate(-ox, -oy);
  draw(ctx, r);
  ctx.restore();
  const img = rgbaToGray(ctx.getImageData(0, 0, size, size).data, size, size);
  for (let y = 0; y < size; y++) {
    const py = oy + y;
    if (py < 0 || py >= out.height) continue;
    for (let x = 0; x < size; x++) {
      const px = ox + x;
      if (px < 0 || px >= out.width) continue;
      const v = img.data[y * size + x];
      const i = py * out.width + px;
      if (v < out.data[i]) out.data[i] = v;
    }
  }
}

/** 用紙SVGをラスタ化し、練習マスに合成の字を書き込む */
export function fillSheet(
  set: PracticeSet,
  writing: (row: number, attempt: number) => Stroke | null,
  pxPerMm = 6,
): GrayImage {
  const out = baseSheet(set, pxPerMm);
  set.chars.forEach((_, row) => {
    for (let a = 0; a < 4; a++) {
      const s = writing(row, a);
      if (!s) continue;
      drawInCell(out, row, a, pxPerMm, (ctx, r) => {
        const size = r.w * pxPerMm;
        const fs = size * MODEL_SCALE * (s.scale ?? 1);
        const cx = (r.x + r.w / 2 + (s.dx ?? 0) * r.w) * pxPerMm;
        const cy = (r.y + r.h / 2 + (s.dy ?? 0) * r.h) * pxPerMm;
        const g = s.gray ?? 60;
        ctx.translate(cx, cy);
        ctx.scale(s.sx ?? 1, s.sy ?? 1);
        ctx.fillStyle = `rgb(${g},${g},${g})`;
        ctx.font = `${fs}px "${(s.weight ?? 600) === 600 ? 'Klee One 600' : 'Klee One'}"`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(s.char, 0, fs * 0.38);
      });
    }
  });
  return out;
}

export interface PhotoOpts {
  rotateDeg?: number;
  /** 台形のゆがみ(上辺を縮める割合) */
  perspective?: number;
  /** 写真の中で用紙が占める大きさ(1=短辺の85%) */
  scale?: number;
  /** 明るさむら: 左端1 → 右端 light 倍 */
  light?: number;
  /** ノイズの強さ(0..1) */
  noise?: number;
  /** ぼかし半径(px) */
  blur?: number;
  /** レンズのたる型ゆがみ(k、0.05 くらいがスマホ相当)。四隅は合っても中ほどがずれる */
  barrel?: number;
  /** 紙のたわみ: 用紙の横方向の中ほどが、高さに対してこの割合だけ下がる */
  bend?: number;
  seed: number;
  outW?: number;
  outH?: number;
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/** 4点対応から射影変換行列(3x3, h33=1)を求める: src → dst */
export function homography(src: [number, number][], dst: [number, number][]): number[] {
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k];
    }
  }
  return [...A.map((row, i) => row[8] / row[i]), 1];
}

/** 机の上に置いた用紙をスマホで撮った写真を模擬する(RGBA) */
export function simulatePhoto(sheet: GrayImage, o: PhotoOpts) {
  const W = o.outW ?? 1500;
  const H = o.outH ?? 2000;
  const rand = rng(o.seed);
  const k = Math.min(W / sheet.width, H / sheet.height) * 0.85 * (o.scale ?? 1);
  const sw = sheet.width * k;
  const sh = sheet.height * k;
  const p = o.perspective ?? 0;
  const local: [number, number][] = [
    [-sw / 2 * (1 - p), -sh / 2],
    [sw / 2 * (1 - p), -sh / 2],
    [sw / 2, sh / 2],
    [-sw / 2, sh / 2],
  ];
  const t = ((o.rotateDeg ?? 0) * Math.PI) / 180;
  const dst = local.map(([x, y]) => [W / 2 + x * Math.cos(t) - y * Math.sin(t), H / 2 + x * Math.sin(t) + y * Math.cos(t)] as [number, number]);
  const src: [number, number][] = [
    [0, 0],
    [sheet.width, 0],
    [sheet.width, sheet.height],
    [0, sheet.height],
  ];
  const Hm = homography(dst, src); // 出力 → 用紙(逆写像)
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x0 = 0; x0 < W; x0++) {
      // レンズのゆがみ: 写真の位置から、ゆがみのない位置を求める
      let x = x0;
      let yy = y;
      if (o.barrel) {
        const nx = (x0 - W / 2) / (W / 2);
        const ny = (y - H / 2) / (W / 2);
        const f = 1 + o.barrel * (nx * nx + ny * ny);
        x = W / 2 + nx * f * (W / 2);
        yy = H / 2 + ny * f * (W / 2);
      }
      const d = Hm[6] * x + Hm[7] * yy + Hm[8];
      const u = (Hm[0] * x + Hm[1] * yy + Hm[2]) / d;
      let v = (Hm[3] * x + Hm[4] * yy + Hm[5]) / d;
      if (o.bend) v -= o.bend * sheet.height * Math.sin((Math.PI * Math.min(Math.max(u, 0), sheet.width)) / sheet.width);
      let val: number;
      if (u >= 0 && v >= 0 && u < sheet.width - 1 && v < sheet.height - 1) {
        const x0 = Math.floor(u);
        const y0 = Math.floor(v);
        const tx = u - x0;
        const ty = v - y0;
        const i = y0 * sheet.width + x0;
        const s = sheet.data;
        val =
          (s[i] * (1 - tx) + s[i + 1] * tx) * (1 - ty) + (s[i + sheet.width] * (1 - tx) + s[i + sheet.width + 1] * tx) * ty;
        val *= 0.92; // 紙は真っ白には写らない
      } else {
        val = 95 + 20 * Math.sin(x0 / 37) * Math.cos(y / 53); // 机
      }
      out[y * W + x0] = val;
    }
  }
  if (o.blur && o.blur > 0) boxBlur(out, W, H, Math.round(o.blur));
  const light = o.light ?? 1;
  const noise = (o.noise ?? 0) * 255;
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const lf = 1 + (light - 1) * (x / W);
      const v = out[i] * lf + (rand() - 0.5) * 2 * noise;
      rgba[i * 4] = v * 1.02;
      rgba[i * 4 + 1] = v;
      rgba[i * 4 + 2] = v * 0.95;
      rgba[i * 4 + 3] = 255;
    }
  }
  return { rgba, width: W, height: H };
}

function boxBlur(a: Float32Array, w: number, h: number, r: number) {
  const tmp = new Float32Array(a.length);
  for (let pass = 0; pass < 2; pass++) {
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
}

/** テスト用: 濃淡画像をRGBAにする */
export function grayToRgba(img: GrayImage): Uint8ClampedArray {
  const out = new Uint8ClampedArray(img.width * img.height * 4);
  for (let i = 0; i < img.data.length; i++) {
    out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = img.data[i];
    out[i * 4 + 3] = 255;
  }
  return out;
}

/** 鉛筆の線(マス内の割合座標 0..1)。細い線・薄い線を作るため */
export interface PencilLines {
  lines: [number, number, number, number][];
  widthMm: number;
  gray: number;
}

/** 用紙SVGをラスタ化し、練習マスに細い鉛筆の線を書き込む */
export function fillSheetLines(
  set: PracticeSet,
  writing: (row: number, attempt: number) => PencilLines | null,
  pxPerMm = 6,
): GrayImage {
  const out = baseSheet(set, pxPerMm);
  set.chars.forEach((_, row) => {
    for (let a = 0; a < 4; a++) {
      const w = writing(row, a);
      if (!w) continue;
      drawInCell(out, row, a, pxPerMm, (ctx, r) => {
        ctx.strokeStyle = `rgb(${w.gray},${w.gray},${w.gray})`;
        ctx.lineWidth = w.widthMm * pxPerMm;
        ctx.lineCap = 'round';
        for (const [x1, y1, x2, y2] of w.lines) {
          ctx.beginPath();
          ctx.moveTo((r.x + x1 * r.w) * pxPerMm, (r.y + y1 * r.h) * pxPerMm);
          ctx.lineTo((r.x + x2 * r.w) * pxPerMm, (r.y + y2 * r.h) * pxPerMm);
          ctx.stroke();
        }
      });
    }
  });
  return out;
}
