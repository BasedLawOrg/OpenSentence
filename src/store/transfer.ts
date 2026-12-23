import type { Case } from '../engine/types';
import { checkCases } from './validate';

export const SCHEMA_VERSION = 1;
export const MIN_PASSPHRASE = 8;
const FORMAT = 'opensentence', ITERATIONS = 600_000;
interface Header { kdf: 'PBKDF2-SHA-256'; iterations: number; salt: string; cipher: 'AES-GCM'; iv: string }

// AES-256-GCM. The header is stored as text and its exact bytes are authenticated with the data.
type Bytes = Uint8Array<ArrayBuffer>;
const utf8 = (s: string): Bytes => new TextEncoder().encode(s);
const toB64 = (b: Bytes) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (s: string): Bytes => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function deriveKey(passphrase: string, salt: Bytes, iterations: number) {
  // Normalized so an accented passphrase works on every keyboard.
  const base = await crypto.subtle.importKey('raw', utf8(passphrase.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export const canEncrypt = () => typeof crypto !== 'undefined' && !!crypto.subtle;

/** The file name never carries a client name. */
export const exportFileName = (d = new Date()) => `cases-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.opensentence.json`;

export async function exportCases(cases: Case[], passphrase?: string): Promise<string> {
  const body = { exportedAt: new Date().toISOString(), cases };
  if (passphrase === undefined) return JSON.stringify({ format: FORMAT, schemaVersion: SCHEMA_VERSION, encrypted: false, ...body }, null, 1);
  if (passphrase.length < MIN_PASSPHRASE) throw new Error(`Use at least ${MIN_PASSPHRASE} characters.`);
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const h: Header = { kdf: 'PBKDF2-SHA-256', iterations: ITERATIONS, salt: toB64(salt), cipher: 'AES-GCM', iv: toB64(iv) };
  const header = JSON.stringify(h);
  const key = await deriveKey(passphrase, salt, ITERATIONS);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8(header) }, key, utf8(JSON.stringify(body)));
  return JSON.stringify({ format: FORMAT, schemaVersion: SCHEMA_VERSION, encrypted: true, header, data: toB64(new Uint8Array(data)) }, null, 1);
}

export type Opened = { encrypted: false; cases: Case[] } | { encrypted: true; unlock: (passphrase: string) => Promise<Case[]> };

/** Reads an export. Throws a message meant for the user. */
export function openExport(text: string): Opened {
  let f: Record<string, unknown>;
  try { f = JSON.parse(text) as Record<string, unknown>; } catch { throw new Error("This isn't an OpenSentence file."); }
  if (typeof f !== 'object' || f === null || f.format !== FORMAT) throw new Error("This isn't an OpenSentence file.");
  if (typeof f.schemaVersion !== 'number' || f.schemaVersion > SCHEMA_VERSION) throw new Error('This file is from a newer version of OpenSentence. Update the app, then import it.');
  if (!f.encrypted) return { encrypted: false, cases: checkCases(f.cases) };

  const damaged = () => new Error('This file is damaged.');
  let h: Header, salt: Bytes, iv: Bytes, data: Bytes;
  try {
    h = JSON.parse(f.header as string) as Header;
    [salt, iv, data] = [fromB64(h.salt), fromB64(h.iv), fromB64(f.data as string)];
  } catch { throw damaged(); }
  // The upper bound keeps a doctored file from freezing the browser.
  if (h.kdf !== 'PBKDF2-SHA-256' || h.cipher !== 'AES-GCM' || salt.length !== 16 || iv.length !== 12 || !(h.iterations >= ITERATIONS && h.iterations <= 10_000_000)) throw damaged();
  return {
    encrypted: true,
    async unlock(passphrase) {
      const key = await deriveKey(passphrase, salt, h.iterations);
      let plain: ArrayBuffer;
      try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: utf8(f.header as string) }, key, data); }
      catch { throw new Error('Wrong passphrase, or the file was changed.'); }
      return checkCases((JSON.parse(new TextDecoder().decode(plain)) as { cases: unknown }).cases);
    },
  };
}

/** Sorts incoming cases by what importing them would do. Matching is by id. */
export function planImport(current: Case[], incoming: Case[]) {
  const mine = new Map(current.map(c => [c.id, c]));
  const added: Case[] = [], changed: Case[] = [], same: Case[] = [];
  for (const c of incoming) {
    const old = mine.get(c.id);
    (!old ? added : canonical(old) === canonical(c) ? same : changed).push(c);
  }
  return { added, changed, same };
}
const canonical = (v: unknown): string => JSON.stringify(v, (_, x: unknown) =>
  (typeof x === 'object' && x !== null && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
