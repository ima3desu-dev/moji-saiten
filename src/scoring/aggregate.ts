import type { AdviceKey, CellResult } from './types';

export interface CharSummary {
  char: string;
  row: number;
  /** 記入されたマスの平均(整数)。記入なしなら null */
  score: number | null;
  cells: CellResult[];
  /** 一番点の低いマスのアドバイス */
  advice: AdviceKey | null;
}

export interface SheetResult {
  setId: number;
  /** 用紙全体の記入マスの平均(整数)。記入なしなら null */
  total: number | null;
  chars: CharSummary[];
  scorerId: string;
}

const mean = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

export function aggregate(
  setId: number,
  chars: string[],
  cells: { row: number; result: CellResult }[],
  scorerId: string,
): SheetResult {
  const summaries = chars.map((char, row): CharSummary => {
    const mine = cells.filter((c) => c.row === row).map((c) => c.result);
    const filled = mine.filter((c) => !c.empty);
    const worst = filled.reduce<CellResult | null>((w, c) => (!w || c.total < w.total ? c : w), null);
    return { char, row, score: mean(filled.map((c) => c.total)), cells: mine, advice: worst?.advice ?? null };
  });
  const all = cells.filter((c) => !c.result.empty).map((c) => c.result.total);
  return { setId, total: mean(all), chars: summaries, scorerId };
}
