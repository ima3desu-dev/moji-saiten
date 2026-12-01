// @vitest-environment jsdom
import { createCanvas2D } from '../../src/ui/canvas';

test('uses_offscreen_canvas_when_2d_supported', () => {
  const ctx = { tag: 'offscreen' };
  class FakeOffscreen {
    constructor(public width: number, public height: number) {}
    getContext() { return ctx; }
  }
  const r = createCanvas2D(10, 20, { OffscreenCanvas: FakeOffscreen as never });
  expect(r.ctx).toBe(ctx);
});

test('falls_back_to_dom_canvas_without_offscreen (iOS < 16.4)', () => {
  const ctx = { tag: 'dom' };
  const created: HTMLCanvasElement[] = [];
  const doc = {
    createElement: () => {
      const c = { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
      created.push(c);
      return c;
    },
  };
  const r = createCanvas2D(10, 20, { OffscreenCanvas: undefined, document: doc as never });
  expect(r.ctx).toBe(ctx);
  expect(created[0].width).toBe(10);
  expect(created[0].height).toBe(20);
});

test('falls_back_when_offscreen_has_no_2d', () => {
  const ctx = { tag: 'dom' };
  class NoCtx {
    constructor(public width: number, public height: number) {}
    getContext() { return null; }
  }
  const doc = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  expect(createCanvas2D(4, 4, { OffscreenCanvas: NoCtx as never, document: doc as never }).ctx).toBe(ctx);
});
