import { createSafeStorage, type KV } from '../../src/store/storage';
import { addProfile, listProfiles, renameProfile, removeProfile, getLastProfileId, setLastProfileId } from '../../src/store/profiles';
import { addHistory, listHistory, previousCharScore, previousSetTotal, type HistoryEntry } from '../../src/store/history';

class MapStorage implements Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

const kv = (): KV => createSafeStorage(new MapStorage() as unknown as Storage);
const entry = (profileId: string, at: string, setId: number, total: number | null, chars: [string, number | null][]): HistoryEntry => ({
  at, profileId, setId, total, chars: chars.map(([char, score]) => ({ char, score })),
});

test('throwing_storage_falls_back_to_memory', () => {
  const bad = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('quota'); }, removeItem: () => { throw new Error('x'); } };
  const s = createSafeStorage(bad as unknown as Storage);
  s.set('a', '1');
  expect(s.get('a')).toBe('1');
  expect(s.persistent).toBe(false);
  const p = addProfile(s, 'たろう');
  expect(listProfiles(s)).toEqual([p]);
});

test('working_storage_is_persistent', () => {
  const s = createSafeStorage(new MapStorage() as unknown as Storage);
  s.set('a', '1');
  expect(s.persistent).toBe(true);
});

test('profiles_crud', () => {
  const s = kv();
  const a = addProfile(s, '  たろう ');
  const b = addProfile(s, 'はなこ');
  expect(a).toEqual({ id: 'p1', name: 'たろう' });
  expect(b.id).toBe('p2');
  renameProfile(s, 'p2', 'はな');
  expect(listProfiles(s).map((p) => p.name)).toEqual(['たろう', 'はな']);
  setLastProfileId(s, 'p2');
  expect(getLastProfileId(s)).toBe('p2');
  removeProfile(s, 'p2');
  expect(listProfiles(s)).toEqual([a]);
  expect(getLastProfileId(s)).toBeNull();
  expect(addProfile(s, 'じろう').id).toBe('p3'); // ID は使い回さない
});

test('empty_name_rejected', () => {
  expect(() => addProfile(kv(), '   ')).toThrow();
  const s = kv();
  addProfile(s, 'a');
  expect(() => renameProfile(s, 'p1', '')).toThrow();
});

test('history_is_per_profile', () => {
  const s = kv();
  addHistory(s, entry('p1', '2026-12-01T10:00:00Z', 6, 80, [['一', 80]]));
  addHistory(s, entry('p1', '2026-12-02T10:00:00Z', 6, 88, [['一', 88]]));
  addHistory(s, entry('p2', '2026-12-02T11:00:00Z', 6, 50, [['一', 50]]));
  expect(listHistory(s, 'p1').map((e) => e.total)).toEqual([88, 80]);
  expect(listHistory(s, 'p2')).toHaveLength(1);
});

test('previous_score_ignores_other_child', () => {
  const s = kv();
  addHistory(s, entry('p1', '2026-12-01T10:00:00Z', 6, 80, [['一', 80], ['右', null]]));
  addHistory(s, entry('p2', '2026-12-02T10:00:00Z', 6, 50, [['一', 50]]));
  const now = '2026-12-03T10:00:00Z';
  expect(previousCharScore(s, 'p1', '一', now)).toBe(80);
  expect(previousCharScore(s, 'p1', '右', now)).toBeNull();
  expect(previousSetTotal(s, 'p1', 6, now)).toBe(80);
  expect(previousSetTotal(s, 'p1', 6, '2026-12-01T10:00:00Z')).toBeNull(); // 自分自身より前だけ
  expect(previousSetTotal(s, 'p2', 7, now)).toBeNull();
});

test('remove_profile_removes_history', () => {
  const s = kv();
  addProfile(s, 'a');
  addHistory(s, entry('p1', '2026-12-01T10:00:00Z', 6, 80, []));
  removeProfile(s, 'p1');
  expect(listHistory(s, 'p1')).toEqual([]);
});

test('corrupt_json_is_ignored', () => {
  const st = new MapStorage();
  st.setItem('moji.profiles', '{broken');
  st.setItem('moji.history.p1', 'nope');
  const s = createSafeStorage(st as unknown as Storage);
  expect(listProfiles(s)).toEqual([]);
  expect(listHistory(s, 'p1')).toEqual([]);
});
