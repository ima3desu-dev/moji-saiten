/** 2D描画用のキャンバスを作る。OffscreenCanvas が使えない端末(iOS 16.4 より前など)では DOM の canvas を使う */
export interface CanvasEnv {
  OffscreenCanvas?: new (w: number, h: number) => { getContext(type: '2d', opts?: object): unknown };
  document?: { createElement(tag: 'canvas'): HTMLCanvasElement };
}

export function createCanvas2D(
  w: number,
  h: number,
  env: CanvasEnv = globalThis as unknown as CanvasEnv,
): { ctx: CanvasRenderingContext2D } {
  if (env.OffscreenCanvas) {
    try {
      const ctx = new env.OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
      if (ctx) return { ctx: ctx as CanvasRenderingContext2D };
    } catch {
      /* 下の DOM canvas を使う */
    }
  }
  const c = env.document!.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D canvas is not available');
  return { ctx };
}
