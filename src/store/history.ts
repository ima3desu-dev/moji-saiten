import { readJson, type KV } from './storage';

export interface HistoryEntry {
  /** ISO 8601 */
  at: string;
  profileId: string;
  setId: number;
  total: number | null;
  chars: { char: string; score: number | null }[];
}

const key = (profileId: string) => `moji.history.${profileId}`;

function load(kv: KV, profileId: string): HistoryEntry[] {
  const v = readJson<unknown>(kv, key(profileId), []);
  return Array.isArray(v) ? (v as HistoryEntry[]) : [];
}

export function addHistory(kv: KV, e: HistoryEntry): void {
  kv.set(key(e.profileId), JSON.stringify([...load(kv, e.profileId), e]));
}

/** 新しい順 */
export function listHistory(kv: KV, profileId: string): HistoryEntry[] {
  return [...load(kv, profileId)].sort((a, b) => b.at.localeCompare(a.at));
}

/** before より前で一番新しい、その文字の点数(記入があったもの) */
export function previousCharScore(kv: KV, profileId: string, char: string, before: string): number | null {
  for (const e of listHistory(kv, profileId)) {
    if (e.at >= before) continue;
    const c = e.chars.find((c) => c.char === char && c.score != null);
    if (c) return c.score;
  }
  return null;
}

/** before より前で一番新しい、そのセットの合計点 */
export function previousSetTotal(kv: KV, profileId: string, setId: number, before: string): number | null {
  for (const e of listHistory(kv, profileId)) if (e.at < before && e.setId === setId && e.total != null) return e.total;
  return null;
}
