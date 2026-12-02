export interface KV {
  get(k: string): string | null;
  set(k: string, v: string): void;
  remove(k: string): void;
}

/**
 * ブラウザのストレージを安全に包む。読み書きで例外が出たら(プライベートモード・容量不足など)
 * メモリに切り替え、persistent=false にする。アプリはそのまま動き続ける。
 */
export function createSafeStorage(backing?: Storage): KV & { readonly persistent: boolean } {
  const mem = new Map<string, string>();
  let ok = !!backing;
  const fail = () => {
    ok = false;
  };
  return {
    get persistent() {
      return ok;
    },
    get(k) {
      if (mem.has(k)) return mem.get(k)!;
      if (!ok) return null;
      try {
        return backing!.getItem(k);
      } catch {
        fail();
        return null;
      }
    },
    set(k, v) {
      mem.set(k, v);
      if (!ok) return;
      try {
        backing!.setItem(k, v);
      } catch {
        fail();
      }
    },
    remove(k) {
      mem.delete(k);
      if (!ok) return;
      try {
        backing!.removeItem(k);
      } catch {
        fail();
      }
    },
  };
}

export function readJson<T>(kv: KV, key: string, fallback: T): T {
  const raw = kv.get(key);
  if (raw == null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
