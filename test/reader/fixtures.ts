import { getSet } from '../../src/data/sets';
import { fillSheet, simulatePhoto, type PhotoOpts } from '../helpers/synth';
import type { GrayImage } from '../../src/core/image';

let cached: GrayImage | null = null;
/** 「1年 漢字①」の全マスにお手本どおりの字を書いた用紙(6px/mm) */
export function neatSheet(): GrayImage {
  if (!cached) {
    const set = getSet(6)!;
    cached = fillSheet(set, (row) => ({ char: set.chars[row] }));
  }
  return cached;
}

export function photo(opts: Partial<PhotoOpts> = {}) {
  return simulatePhoto(neatSheet(), { seed: 1, outW: 1500, outH: 2000, ...opts });
}
