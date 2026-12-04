// テスト用の日記の紙(オリジナルのデザイン。形だけを利用者の日記帳に合わせている)
import { createCanvas, Image, type Canvas } from '@napi-rs/canvas';
import { rgbaToGray, type GrayImage } from '../../src/core/image';
import { tokenize, type Token } from '../../src/diary/tokens';
import './canvasNode'; // フォントの登録

export const SHEET = { w: 297, h: 210 }; // A4横(mm)
export const BOX = { x: 15, w: 267, h: 42, header: 7, gap: 6, top: 14 };
export const ROW_H = (BOX.h - BOX.header) / 3;

export const boxY = (i: number) => BOX.top + i * (BOX.h + BOX.gap);

function diarySvg(): string {
  const parts: string[] = [];
  for (let i = 0; i < 4; i++) {
    const y = boxY(i);
    // 裏写り(うすい、少しずれた枠)
    parts.push(`<rect x="${BOX.x + 8}" y="${y + 2}" width="${BOX.w}" height="${BOX.h}" fill="none" stroke="#ececec" stroke-width="0.3"/>`);
    parts.push(`<rect x="${BOX.x}" y="${y}" width="${BOX.w}" height="${BOX.h}" fill="none" stroke="#333" stroke-width="0.35"/>`);
    parts.push(`<line x1="${BOX.x}" y1="${y + BOX.header}" x2="${BOX.x + BOX.w}" y2="${y + BOX.header}" stroke="#333" stroke-width="0.3"/>`);
    for (let r = 1; r < 3; r++) {
      const ly = y + BOX.header + r * ROW_H;
      parts.push(`<line x1="${BOX.x}" y1="${ly}" x2="${BOX.x + BOX.w}" y2="${ly}" stroke="#444" stroke-width="0.25" stroke-dasharray="1 0.8"/>`);
    }
    parts.push(
      `<text x="${BOX.x + BOX.w * 0.45}" y="${y + 5.3}" font-family="Klee One" font-size="4" text-anchor="middle" fill="#333">令和　　年　　月　　日　　曜日　天気</text>`,
    );
  }
  // 右下のイラストのかわり(オリジナルの簡単な図形)
  parts.push(`<circle cx="${BOX.x + BOX.w - 9}" cy="${boxY(3) + 20}" r="6" fill="#999"/>`);
  parts.push(`<rect x="${BOX.x + BOX.w - 15}" y="${boxY(3) + 27}" width="12" height="10" fill="#aaa"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET.w}mm" height="${SHEET.h}mm" viewBox="0 0 ${SHEET.w} ${SHEET.h}"><rect width="${SHEET.w}" height="${SHEET.h}" fill="#fff"/>${parts.join('')}</svg>`;
}

const bases = new Map<number, GrayImage>();
const canvases = new Map<number, Canvas>();
function base(px: number): GrayImage {
  let b = bases.get(px);
  if (!b) {
    const c = createCanvas(Math.round(SHEET.w * px), Math.round(SHEET.h * px));
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    const img = new Image();
    img.src = Buffer.from(diarySvg());
    ctx.drawImage(img, 0, 0, c.width, c.height);
    b = rgbaToGray(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
    bases.set(px, b);
  }
  return { width: b.width, height: b.height, data: new Uint8Array(b.data) };
}

export interface WriteOpts {
  /** 字の大きさ(行の高さに対する割合。既定 0.72) */
  size?: number | ((i: number) => number);
  /** 字の間のすきま(行の高さに対する割合。既定 0.12) */
  gap?: number | ((i: number) => number);
  /** 上下のずれ(行の高さに対する割合) */
  dy?: (i: number) => number;
  gray?: number;
  /** 字の太さ(既定 600。うすい鉛筆の細い線は 400) */
  weight?: 400 | 600;
}

/** 正解: 各字の外枠(mm、用紙の座標) */
export interface TruthBox {
  token: Token;
  entry: number;
  row: number;
  x0: number;
  x1: number;
}

/** 日記の紙に、枠ごとの文章を書く。行の右端で次の行へ */
export function writeDiary(texts: (string | null)[], opts: WriteOpts = {}, px = 6): { page: GrayImage; truth: TruthBox[] } {
  const page = base(px);
  const truth: TruthBox[] = [];
  const W = Math.round(SHEET.w * px);
  const H = Math.round(SHEET.h * px);
  let c = canvases.get(px);
  if (!c) canvases.set(px, (c = createCanvas(W, H)));
  const ctx = c.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  let n = 0;
  texts.forEach((text, e) => {
    if (!text) return;
    let row = 0;
    let x = BOX.x + 4;
    for (const t of tokenize(text)) {
      const size = typeof opts.size === 'function' ? opts.size(n) : (opts.size ?? 0.72);
      const fs = ROW_H * size;
      const wFactor = t.kind === 'full' ? 1 : t.kind === 'small' ? 0.72 : 0.6;
      const adv = fs * wFactor;
      if (x + adv > BOX.x + BOX.w - 4) {
        row++;
        x = BOX.x + 4;
        if (row > 2) break;
      }
      const cy = boxY(e) + BOX.header + (row + 0.5) * ROW_H + (opts.dy?.(n) ?? 0) * ROW_H;
      const g = opts.gray ?? 60;
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.font = `${fs * px}px "${(opts.weight ?? 600) === 600 ? 'Klee One 600' : 'Klee One'}"`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      // 字の外枠に合わせるため、字の幅の中央に置く
      const m = ctx.measureText(t.char);
      ctx.fillText(t.char, (x + adv / 2) * px - m.width / 2, cy * px);
      truth.push({ token: t, entry: e, row, x0: x, x1: x + adv });
      x += adv + ROW_H * (typeof opts.gap === 'function' ? opts.gap(n) : (opts.gap ?? 0.12));
      n++;
    }
  });
  const ink = rgbaToGray(ctx.getImageData(0, 0, W, H).data, W, H);
  for (let i = 0; i < page.data.length; i++) if (ink.data[i] < page.data[i]) page.data[i] = ink.data[i];
  return { page, truth };
}
