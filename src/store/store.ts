import { useSyncExternalStore } from 'react';
import type { Case } from '../engine/types';
import { indexedDbBackend, type Backend } from './backend';

export interface StoreState {
  ready: boolean;
  /** False when the browser won't keep data. Cases then live in memory until the tab closes. */
  persistent: boolean;
  /** Set when a write failed after a good start. */
  saveFailed: boolean;
  cases: Case[];
}

/** Holds the cases and saves every change right away. */
export class CaseStore {
  state: StoreState = { ready: false, persistent: true, saveFailed: false, cases: [] };
  private listeners = new Set<() => void>();
  constructor(private backend: Backend, private onSaved: () => void = () => {}) {}

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  get = () => this.state;
  private set(patch: Partial<StoreState>) { this.state = { ...this.state, ...patch }; this.listeners.forEach(f => f()); }

  async start() {
    let persistent = await this.backend.check(), cases: Case[] = [];
    if (persistent) try { cases = await this.backend.load(); } catch { persistent = false; }
    this.set({ ready: true, persistent, cases });
  }
  /** Another tab changed something. */
  async reload() {
    if (!this.state.persistent) return;
    try { this.set({ cases: await this.backend.load() }); } catch { /* keep what is on screen */ }
  }

  /** Adds or replaces by id. */
  put(...changed: Case[]) {
    const byId = new Map(this.state.cases.map(c => [c.id, c]));
    for (const c of changed) byId.set(c.id, c);
    this.set({ cases: [...byId.values()] });
    return this.write(() => this.backend.save(changed));
  }
  remove(id: string) {
    this.set({ cases: this.state.cases.filter(c => c.id !== id) });
    return this.write(() => this.backend.remove(id));
  }
  private async write(job: () => Promise<void>) {
    if (!this.state.persistent) return;
    try {
      await job();
      this.onSaved();
    } catch { this.set({ saveFailed: true }); }
  }
}

const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('opensentence');
export const store = new CaseStore(indexedDbBackend(), () => channel?.postMessage('changed'));
if (channel && typeof window !== 'undefined') channel.onmessage = () => void store.reload();
export const useStore = () => useSyncExternalStore(store.subscribe, store.get);
/** True when closing the tab would lose work. */
export const atRisk = (s: StoreState) => s.cases.length > 0 && (!s.persistent || s.saveFailed);
