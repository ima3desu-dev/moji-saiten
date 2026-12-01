import { rgbaToGray, type GrayImage } from '../core/image';
import { MODEL_SCALE } from '../sheet/renderSheet';

/** お手本の字を、白背景・黒字の正方形画像として描く */
export interface GlyphRenderer {
  render(char: string, sizePx: number): GrayImage;
}

/** Canvas 2D の最小限の型(ブラウザと @napi-rs/canvas の共通部分) */
export interface Ctx2D {
  fillStyle: string | unknown;
  font: string;
  textAlign: string;
  textBaseline: string;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray };
}

/**
 * 印刷用紙のお手本(renderSheetSvg)と同じ比率・同じ基準線で字を描く。
 * マス一辺 sizePx、字の大きさは MODEL_SCALE 倍、ベースラインは中心 + 0.38em。
 */
export function drawGlyph(ctx: Ctx2D, char: string, sizePx: number, fontFamily: string, weight = 400): GrayImage {
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, sizePx, sizePx);
  const fs = sizePx * MODEL_SCALE;
  ctx.fillStyle = '#000';
  ctx.font = `${weight} ${fs}px "${fontFamily}"`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(char, sizePx / 2, sizePx / 2 + fs * 0.38);
  return rgbaToGray(ctx.getImageData(0, 0, sizePx, sizePx).data, sizePx, sizePx);
}

export function createBrowserGlyphRenderer(fontFamily: string): GlyphRenderer {
  const cache = new Map<string, GrayImage>();
  return {
    render(char, sizePx) {
      const key = `${char}:${sizePx}`;
      const hit = cache.get(key);
      if (hit) return hit;
      const canvas = new OffscreenCanvas(sizePx, sizePx);
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      const img = drawGlyph(ctx as unknown as Ctx2D, char, sizePx, fontFamily);
      cache.set(key, img);
      return img;
    },
  };
}
