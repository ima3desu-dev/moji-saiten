import { binarize, crop } from '../core/image';
import { READER_CONFIG } from '../reader/config';
import { SHEET_PX_PER_MM } from '../reader/detectSheet';
import type { CellImage } from '../reader/readSheet';
import { DEFAULT_CONFIG, type ScoringConfig } from './config';
import { chamferDistance, computeFeatures, dilate, projectToBox, skeletonize } from './features';
import type { GlyphRenderer } from './glyph';
import type { AdviceKey, CellResult, CharInfo, Scorer } from './types';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const round1 = (v: number) => Math.round(v * 10) / 10;

/** お手本フォントの画像と比べて採点する(端末内だけで動く) */
export function createImageCompareScorer(glyphs: GlyphRenderer, cfg: ScoringConfig = DEFAULT_CONFIG): Scorer {
  const inset = Math.round(READER_CONFIG.cellInsetMm * SHEET_PX_PER_MM);
  return {
    id: 'image-compare-v1',
    async score(cell: CellImage, model: CharInfo): Promise<CellResult> {
      const empty: CellResult = { empty: true, total: 0, shape: 0, sizePos: 0, balance: 0, advice: 'great', wrongChar: false };
      if (cell.empty) return empty;
      const size = cell.ink.width;
      // お手本は印刷と同じくマス全体に描き、切り出しと同じ内側を使う
      const glyph = crop(glyphs.render(model.char, size + 2 * inset), { x: inset, y: inset, w: size, h: size });
      const ref = binarize(glyph, 128);
      // 線の太さに左右されないよう、どちらも細線化してから同じ太さに太らせて比べる
      // (鉛筆の細い線と、お手本フォントの太い線を公平に比べるため)
      const si = skeletonize(cell.ink);
      const sr = skeletonize(ref);
      const r = Math.max(1, Math.round(cfg.featureStrokeMm * SHEET_PX_PER_MM / 2));
      const fi = computeFeatures(dilate(si, r));
      const fr = computeFeatures(dilate(sr, r));
      if (!fi || !fr) return empty;

      // 形: 細線を、どちらもお手本の縦横比の枠に写して比べる
      // (大きさ・縦横比のずれは「大きさ・位置」「バランス」で見るので、形からは外す)
      const d = chamferDistance(
        projectToBox(si, fi.bbox, cfg.normSize, fr.aspect),
        projectToBox(sr, fr.bbox, cfg.normSize, fr.aspect),
      );
      const shape = 50 * clamp01(1 - (d - cfg.shapeD0) / (cfg.shapeD1 - cfg.shapeD0));

      // 大きさ・位置
      const ratio = Math.max(fi.bbox.w, fi.bbox.h) / Math.max(fr.bbox.w, fr.bbox.h);
      const sizeLoss = cfg.sizeWeight * clamp01(Math.abs(Math.log(ratio)) / Math.log(cfg.sizeTol));
      const dx = (fi.bbox.x + fi.bbox.w / 2 - (fr.bbox.x + fr.bbox.w / 2)) / size;
      const dy = (fi.bbox.y + fi.bbox.h / 2 - (fr.bbox.y + fr.bbox.h / 2)) / size;
      const posLoss = cfg.posWeight * clamp01(Math.hypot(dx, dy) / cfg.posTol);
      const sizePos = 25 - sizeLoss - posLoss;

      // バランス
      // 縦横比は、両方の辺にマスの一定割合を足してから比べる(一・二 のような平たい字で、数画素の差が大きく効かないように)
      const pad = cfg.aspectPad * size;
      const aspect = (f: typeof fi) => (f.bbox.w + pad) / (f.bbox.h + pad);
      const la = Math.log(aspect(fi) / aspect(fr));
      const aspectLoss = cfg.aspectWeight * clamp01(Math.abs(la) / Math.log(cfg.aspectTol));
      const qd = fi.quadrantInk.reduce((s, v, i) => s + Math.abs(v - fr.quadrantInk[i]), 0);
      const quadLoss = cfg.quadWeight * clamp01(qd / cfg.quadTol);
      const balance = 25 - aspectLoss - quadLoss;

      const wrongChar = shape < cfg.wrongCharShape;
      let total = shape + sizePos + balance;
      if (!wrongChar) total = Math.max(cfg.floor, total);
      total = Math.round(total);

      let advice: AdviceKey;
      if (wrongChar) advice = 'wrongChar';
      else if (total >= cfg.greatThreshold) advice = 'great';
      else {
        const losses: [AdviceKey, number][] = [
          [ratio < 1 ? 'bigger' : 'smaller', sizeLoss],
          [Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up', posLoss],
          [la > 0 ? 'taller' : 'wider', aspectLoss],
          ['shape', (50 - shape) * cfg.shapeAdviceWeight + quadLoss],
        ];
        advice = losses.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
      }
      return {
        empty: false,
        total,
        shape: round1(shape),
        sizePos: round1(sizePos),
        balance: round1(balance),
        advice,
        wrongChar,
      };
    },
  };
}
