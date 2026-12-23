import { createStore, del, get, set, setMany, values } from 'idb-keyval';
import type { Case } from '../engine/types';
import { newId } from './cases';

/** Where cases live. The store works the same on IndexedDB and in memory. */
export interface Backend {
  /** Write, read and delete a test key. False means nothing will be kept. */
  check(): Promise<boolean>;
  load(): Promise<Case[]>;
  save(cases: Case[]): Promise<void>;
  remove(id: string): Promise<void>;
}

const TEST_KEY = '__storage_check__';

export function indexedDbBackend(): Backend {
  let db: ReturnType<typeof createStore> | null = null;
  // Opened on first use, because opening can throw when storage is blocked.
  const store = () => (db ??= createStore('opensentence', 'cases'));
  return {
    async check() {
      try {
        const stamp = newId();
        await set(TEST_KEY, stamp, store());
        const ok = (await get(TEST_KEY, store())) === stamp;
        await del(TEST_KEY, store());
        return ok;
      } catch { return false; }
    },
    load: async () => (await values(store())).filter(v => typeof v === 'object') as Case[],
    save: cases => setMany(cases.map(c => [c.id, c] as [string, Case]), store()),
    remove: id => del(id, store()),
  };
}
