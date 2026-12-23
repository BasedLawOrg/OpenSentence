import { describe, expect, it } from 'vitest';
import { count, enh, prior, ROW, scenario } from '../../engine/__tests__/build';
import type { Case } from '../../engine/types';
import type { Backend } from '../backend';
import { caseName, newCase, searchCases } from '../cases';
import { atRisk, CaseStore } from '../store';
import { exportCases, exportFileName, openExport, planImport } from '../transfer';

const jane = (o: Partial<Case> = {}): Case => ({ ...newCase({ last: 'Doe', first: 'Jane', middle: 'Q', caseNo: 'SYNTH-001', status: 'Open' }), ...o });
const full = (): Case => {
  const s = scenario([count(1, ROW.robbery2, { enhancements: [enh('12022_5_a', { choice: 'low' })] })], { priors: [prior(1)], custody: { mode: 'dates', days: [], periods: [{ from: '2026-01-01' }] } });
  return jane({ scenarios: [s], activeScenarioId: s.id });
};
function fake(ok = true) {
  const kept = new Map<string, Case>();
  const b: Backend & { kept: typeof kept; broken: boolean } = {
    kept, broken: false,
    check: async () => ok, load: async () => [...kept.values()],
    save: async cs => { if (b.broken) throw new Error('quota'); cs.forEach(c => kept.set(c.id, c)); },
    remove: async id => { kept.delete(id); },
  };
  return b;
}

describe('case store', () => {
  it('saves each change and loads it back', async () => {
    const b = fake(), a = new CaseStore(b), c = jane();
    await a.start();
    await a.put(c);
    await a.put({ ...c, first: 'Janet' });
    const later = new CaseStore(b);
    await later.start();
    expect(later.get().cases.map(x => x.first)).toEqual(['Janet']);
    await later.remove(c.id);
    expect([b.kept.size, later.get().cases.length]).toEqual([0, 0]);
  });
  it('works in memory when storage is unavailable, and says work is at risk', async () => {
    const b = fake(false), s = new CaseStore(b);
    await s.start();
    expect(atRisk(s.get())).toBe(false);
    await s.put(jane());
    expect([s.get().cases.length, b.kept.size, atRisk(s.get())]).toEqual([1, 0, true]);
  });
  it('a failed save keeps the case on screen and is reported', async () => {
    const b = fake(), s = new CaseStore(b);
    await s.start();
    b.broken = true;
    await s.put(jane());
    expect([s.get().cases.length, s.get().saveFailed, atRisk(s.get())]).toEqual([1, true, true]);
  });
});

describe('case list', () => {
  it('searches names and case numbers', () => {
    const cs = [jane(), jane({ last: 'Roe', first: 'Richard', caseNo: 'SYNTH-002' })], find = (q: string) => searchCases(cs, q).map(c => c.last);
    expect([find(''), find('roe'), find('synth-001'), find('Doe, Jane'), find('doe 002')]).toEqual([['Doe', 'Roe'], ['Roe'], ['Doe'], ['Doe'], []]);
    expect(caseName(cs[0])).toBe('Doe, Jane Q');
  });
});

describe('export and import', () => {
  const pass = 'synthetic passphrase é';
  it('round-trips in the clear', async () => {
    const c = full(), o = openExport(await exportCases([c]));
    expect(!o.encrypted && o.cases).toEqual([c]);
  });
  it('round-trips encrypted, and hides the names', async () => {
    const c = full(), text = await exportCases([c], pass), o = openExport(text);
    // Random base64 can spell a bare "Doe", so look for text with characters around it that base64 lacks.
    const leaks = /Doe\\?"|SYNTH-|scenarios/;
    expect(await exportCases([c])).toMatch(leaks);
    expect(text).not.toMatch(leaks);
    const h = JSON.parse(JSON.parse(text).header);
    expect([h.iterations, atob(h.salt).length, atob(h.iv).length]).toEqual([600000, 16, 12]);
    if (!o.encrypted) throw new Error('not encrypted');
    expect(await o.unlock(pass)).toEqual([c]);
    // The same passphrase typed with a combining accent.
    expect(await o.unlock(pass.normalize('NFD'))).toEqual([c]);
    await expect(o.unlock('wrong passphrase')).rejects.toThrow('Wrong passphrase');
  });
  it('uses a new salt and IV every time', async () => {
    const [a, b] = await Promise.all([exportCases([], pass), exportCases([], pass)]).then(x => x.map(t => JSON.parse(JSON.parse(t).header)));
    expect([a.salt === b.salt, a.iv === b.iv]).toEqual([false, false]);
  });
  it('rejects a changed header, changed data or weakened settings', async () => {
    const f = JSON.parse(await exportCases([jane()], pass));
    const open = (o: object) => { const x = openExport(JSON.stringify({ ...f, ...o })); if (!x.encrypted) throw new Error('not encrypted'); return x.unlock(pass); };
    await expect(open({ header: `${f.header} ` })).rejects.toThrow('Wrong passphrase');
    await expect(open({ data: (f.data[0] === 'A' ? 'B' : 'A') + f.data.slice(1) })).rejects.toThrow('Wrong passphrase');
    for (const n of ['1000', '99999999999']) expect(() => openExport(JSON.stringify({ ...f, header: f.header.replace('600000', n) }))).toThrow('damaged');
  });
  it('refuses short passphrases, other files and newer versions', async () => {
    await expect(exportCases([], 'short')).rejects.toThrow('at least 8');
    for (const t of ['nope', '[]', 'null', '{"cases":[]}']) expect(() => openExport(t)).toThrow("isn't an OpenSentence file");
    expect(() => openExport('{"format":"opensentence","schemaVersion":2,"cases":[]}')).toThrow('newer version');
  });
  it('refuses damaged cases', async () => {
    const bad = async (change: (c: any) => void) => { const c = structuredClone(full()); change(c); const t = await exportCases([c]); return () => openExport(t); };
    expect(await bad(c => { delete c.last; })).toThrow('cases[1].last should be text');
    expect(await bad(c => { c.scenarios[0].counts[0].mode = 'XX'; })).toThrow('should be one of CS');
    expect(await bad(c => { c.scenarios[0].counts[0].offenseId = 'pc-none'; })).toThrow("doesn't have (pc-none)");
    expect(await bad(c => { c.activeScenarioId = 'x'; })).toThrow('no active scenario');
    const c = jane(), twice = await exportCases([c, c]);
    expect(() => openExport(twice)).toThrow('same id');
  });
  it('plans an import by id, ignoring key order', () => {
    const a = jane(), b = jane(), n = jane();
    const p = planImport([a, b], [Object.fromEntries(Object.entries(a).reverse()) as unknown as Case, { ...b, first: 'Changed' }, n]);
    expect([p.same.length, p.changed.map(c => c.id), p.added.map(c => c.id)]).toEqual([1, [b.id], [n.id]]);
  });
  it('the file name has no client name', () => expect(exportFileName(new Date(2026, 0, 5))).toBe('cases-2026-01-05.opensentence.json'));
});
