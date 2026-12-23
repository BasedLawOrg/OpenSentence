import { build } from 'vite';
import { describe, expect, it } from 'vitest';

// BUILD_PLAN.md section 8: nothing in the shipped files may be able to call the network.
const CALLS = /\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bsendBeacon\b|\bEventSource\b/g;
describe('no network', () => {
  for (const mode of ['production', 'single']) it(`${mode} build has no network calls`, async () => {
    const out = await build({ mode, logLevel: 'silent', build: { write: false } });
    const files = (Array.isArray(out) ? out : [out]).flatMap(o => ('output' in o ? o.output : []));
    const text = files.map(f => (f.type === 'chunk' ? f.code : String(f.source))).join('\n');
    expect(text.length).toBeGreaterThan(1_000_000);
    expect(text.match(CALLS) ?? []).toEqual([]);
  }, 60_000);
  it('the scan would catch one', () => expect('await fetch("x")'.match(CALLS)).toHaveLength(1));
});
