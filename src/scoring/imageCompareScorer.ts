import { binarize, crop } from '../core/image';
import { READER_CONFIG } from '../reader/config';
import { SHEET_PX_PER_MM } from '../reader/detectSheet';
import type { CellImage } from '../reader/readSheet';
import { DEFAULT_CONFIG, type ScoringConfig } from './config';
import { chamferDistance, computeFeatures, projectToBox, skeletonize } from './features';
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
      const fi = computeFeatures(cell.ink);
      const fr = computeFeatures(ref);
      if (!fi || !fr) return empty;

      // 形: 元の解像度で細線化し、どちらもお手本の縦横比の枠に写して比べる
      // (大きさ・縦横比のずれは「大きさ・位置」「バランス」で見るので、形からは外す)
      const d = chamferDistance(
        projectToBox(skeletonize(cell.ink), fi.bbox, cfg.normSize, fr.aspect),
        projectToBox(skeletonize(ref), fr.bbox, cfg.normSize, fr.aspect),
      );
      const shape = 50 * clamp01(1 - (d - cfg.shapeD0) / (cfg.shapeD1 - cfg.shapeD0));

      // 大きさ・位置
      const r = Math.max(fi.bbox.w, fi.bbox.h) / Math.max(fr.bbox.w, fr.bbox.h);
      const sizeLoss = cfg.sizeWeight * clamp01(Math.abs(Math.log(r)) / Math.log(cfg.sizeTol));
      const dx = (fi.bbox.x + fi.bbox.w / 2 - (fr.bbox.x + fr.bbox.w / 2)) / size;
      const dy = (fi.bbox.y + fi.bbox.h / 2 - (fr.bbox.y + fr.bbox.h / 2)) / size;
      const posLoss = cfg.posWeight * clamp01(Math.hypot(dx, dy) / cfg.posTol);
      const sizePos = 25 - sizeLoss - posLoss;

      // バランス
      const la = Math.log(fi.aspect / fr.aspect);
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
          [r < 1 ? 'bigger' : 'smaller', sizeLoss],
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
