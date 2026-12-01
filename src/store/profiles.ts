import { readJson, type KV } from './storage';

export interface Profile {
  id: string;
  name: string;
}

const KEY = 'moji.profiles';
const LAST = 'moji.lastProfile';

interface Stored {
  nextId: number;
  profiles: Profile[];
}

function load(kv: KV): Stored {
  const s = readJson<Stored | null>(kv, KEY, null);
  if (!s || !Array.isArray(s.profiles) || typeof s.nextId !== 'number') return { nextId: 1, profiles: [] };
  return s;
}

const save = (kv: KV, s: Stored) => kv.set(KEY, JSON.stringify(s));

function cleanName(name: string): string {
  const n = name.trim();
  if (!n) throw new Error('名前を入れてね');
  return n;
}

export function listProfiles(kv: KV): Profile[] {
  return load(kv).profiles;
}

export function addProfile(kv: KV, name: string): Profile {
  const s = load(kv);
  const p = { id: `p${s.nextId}`, name: cleanName(name) };
  save(kv, { nextId: s.nextId + 1, profiles: [...s.profiles, p] });
  return p;
}

export function renameProfile(kv: KV, id: string, name: string): void {
  const s = load(kv);
  const n = cleanName(name);
  save(kv, { ...s, profiles: s.profiles.map((p) => (p.id === id ? { ...p, name: n } : p)) });
}

/** その子の履歴も消す */
export function removeProfile(kv: KV, id: string): void {
  const s = load(kv);
  save(kv, { ...s, profiles: s.profiles.filter((p) => p.id !== id) });
  kv.remove(`moji.history.${id}`);
  if (getLastProfileId(kv) === id) kv.remove(LAST);
}

export function getLastProfileId(kv: KV): string | null {
  return kv.get(LAST);
}

export function setLastProfileId(kv: KV, id: string): void {
  kv.set(LAST, id);
}
