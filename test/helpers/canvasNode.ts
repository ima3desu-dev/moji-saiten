import { createCanvas, GlobalFonts, Image, type Canvas, type SKRSContext2D } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';
import { rgbaToGray, type GrayImage } from '../../src/core/image';
import { drawGlyph, type Ctx2D, type GlyphRenderer } from '../../src/scoring/glyph';
import { PAGE } from '../../src/sheet/layout';

const root = fileURLToPath(new URL('../../', import.meta.url));
GlobalFonts.registerFromPath(`${root}public/fonts/KleeOne-Regular-subset.ttf`, 'Klee One');
GlobalFonts.registerFromPath(`${root}test/fixtures/KleeOne-SemiBold-subset.ttf`, 'Klee One 600');

export const asCtx = (ctx: SKRSContext2D) => ctx as unknown as Ctx2D;

const glyphCache = new Map<string, GrayImage>();
export const nodeGlyphRenderer: GlyphRenderer = {
  render(char, sizePx) {
    const key = `${char}:${sizePx}`;
    const hit = glyphCache.get(key);
    if (hit) return hit;
    const ctx = createCanvas(sizePx, sizePx).getContext('2d');
    const img = drawGlyph(asCtx(ctx), char, sizePx, 'Klee One');
    glyphCache.set(key, img);
    return img;
  },
};

// 大きな canvas を毎回作ると、ネイティブのメモリがすぐには解放されずテストが落ちるので、大きさごとに1つを使い回す
const canvases = new Map<string, Canvas>();

/** 用紙SVGを描いた canvas を返す(同期)。canvas は使い回すので、次に呼ぶ前に読み終えること */
export function svgCanvas(svg: string, pxPerMm: number) {
  const w = Math.round(PAGE.w * pxPerMm);
  const h = Math.round(PAGE.h * pxPerMm);
  const key = `${w}x${h}`;
  let canvas = canvases.get(key);
  if (!canvas) {
    canvas = createCanvas(w, h);
    canvases.set(key, canvas);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  const image = new Image();
  image.src = Buffer.from(svg);
  ctx.drawImage(image, 0, 0, w, h);
  return { canvas, ctx };
}

/** SVG(mm単位の用紙)を pxPerMm でラスタ化して濃淡画像にする */
export function rasterizeSvg(svg: string, pxPerMm: number): GrayImage {
  const { canvas, ctx } = svgCanvas(svg, pxPerMm);
  return rgbaToGray(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
}
