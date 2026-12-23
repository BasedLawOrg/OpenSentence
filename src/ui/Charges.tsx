import { useRef, useState } from 'react';
import { appliesTo, enhancementById, ENHANCEMENTS, type EnhancementDef, type EnhancementTerm } from '../data/enhancements';
import { offenseById, type Offense } from '../data/openpc';
import { parsePunishment } from '../data/punishment';
import { noRowText, searchCharges, type ChargeHit } from '../data/search';
import { stepDowns, type CountResult, type Result } from '../engine/calculate';
import { ATTEMPTED_ROBBERY_2, isMurder, isRobbery2, misdemeanorRows, OWN_ATTEMPT_TERM, scaleTerm, term, upperAllowed } from '../engine/terms';
import type { Count, EnhancementOnCount, Mode, ProofBasis, Punishment, Scenario, TermChoice, Warning } from '../engine/types';
import { addCount, newEnhancement, patchCount, patchEnhancement, removeCount, setPrincipal, setStrikeCount } from '../store/edit';
import { Check, Combo, Pick, Steps, TermPicker } from './controls';
import { Icon } from './icons';
import { Priors } from './Priors';
import { countTerm, ROLE, shortTerm } from './why';

type Edit = (next: Scenario, undo?: string) => void;
const cite = (id: string) => { const o = offenseById.get(id)!; return `${o.code} ${o.section}`; };
const MODES: [Mode, string][] = [['CS', 'Consecutive'], ['CC', 'Concurrent'], ['STAYED_654', 'Stayed (654)'], ['FULL_TERM_CS', 'Full-term CS']];
const PROOF: [ProofBasis, string][] = [['none', 'Not proved'], ['stipulated', 'Stipulated'], ['jury', 'Found by a jury'], ['court_after_waiver', 'Found by the court after a waiver'], ['certified_record_fact_of_conviction', 'Certified record of a prior']];
const BARE_PRIOR = 'CRC 4.421(c)';

function termText(t: EnhancementTerm): string {
  switch (t.kind) {
    case 'triad': return `${t.low / 12}, ${t.mid / 12} or ${t.up / 12} years`;
    case 'fixed': return `${t.months / 12} year${t.months === 12 ? '' : 's'}`;
    case 'fixedIndeterminate': return `${t.minYears} to life`;
    case 'perVictim': return `${t.months / 12} year per victim, up to ${t.max}`;
    case 'perPrior': return `${t.months / 12} years per prior`;
    case 'tiers': return 'Term depends on the finding';
    case 'alternativeScheme': return 'Life term that replaces the base term';
  }
}
/** Terms for priors and strikes come from the priors panel instead. */
const ON_COUNTS = ENHANCEMENTS.filter(d => d.term.kind !== 'perPrior' && !(d.term.kind === 'alternativeScheme' && d.term.handledBy));
const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9.]/g, '');
function searchEnhancements(q: string, row: Offense, used: string[]): EnhancementDef[] {
  const words = q.toLowerCase().split(/\s+/).filter(w => w && !/^(pc|hs|vc)$/.test(w));
  const listed = (d: EnhancementDef) => (d.requires ? (appliesTo(d, row) ? 0 : 2) : 1);
  return ON_COUNTS.filter(d => !used.includes(d.id))
    .filter(d => { const o = offenseById.get(d.id)!; return words.every(w => o.desc.toLowerCase().includes(w) || (flat(w) !== '' && flat(o.section).startsWith(flat(w)))); })
    .sort((a, b) => listed(a) - listed(b));
}

export function Charges({ s, result, edit }: { s: Scenario; result: Result; edit: Edit }) {
  const strikes = s.priors.filter(p => p.isStrike).length;
  const [priors, setPriors] = useState(false), [open, setOpen] = useState<Record<string, boolean>>({});
  return (
    <>
      <div className="add">
        <Combo<ChargeHit> label="Add charge" placeholder="Add a charge: 245a1, 211, 664/187, burglary" autoFocus={!s.counts.length}
          search={q => searchCharges(q)} itemKey={h => h.offense.id} onAdd={h => edit(addCount(s, h.offense, h.attempt))}
          render={h => <><b>{h.attempt ? '664/' : ''}{h.offense.code} {h.offense.section}</b> <span className="tag">{h.offense.severity}</span><span>{h.offense.desc}</span> <span className="muted">{h.offense.sentence}</span>{h.note && <span className="via">{h.note[0].toUpperCase() + h.note.slice(1)}</span>}</>}
          empty={q => noRowText(q) ?? (ENHANCEMENTS.some(d => flat(q).replace(/^(pc|hs|vc)/, '') && flat(offenseById.get(d.id)!.section).startsWith(flat(q).replace(/^(pc|hs|vc)/, '')))
            ? 'That is an enhancement. Add the charge first, then use "Add enhancement" under it.' : `No charge matches "${q}".`)} />
        <div className="strikes">
          <span id="strikes">Prior strikes</span>
          <span className="seg" role="group" aria-labelledby="strikes">
            {[0, 1, 2].map(n => <button key={n} type="button" aria-pressed={Math.min(strikes, 2) === n} onClick={() => { const next = setStrikeCount(s, n); if (next !== s) edit(next); setPriors(n > 0 || next.priors.length > 0); }}>{n === 2 ? '2+' : n}</button>)}
          </span>
          <button className="quiet" aria-expanded={priors} aria-controls="priors" onClick={() => setPriors(!priors)}>Priors ({s.priors.length})<Icon name="down" /></button>
        </div>
      </div>
      {priors && <Priors s={s} edit={edit} />}
      {s.counts.length ? (
        <ol className="card counts" aria-label="Charges">{s.counts.map(c => (
          <CountRow key={c.id} c={c} s={s} r={result.counts.find(x => x.id === c.id)!} result={result} edit={edit} open={!!open[c.id]} setOpen={v => setOpen(o => ({ ...o, [c.id]: v }))} />))}</ol>
      ) : <div className="card empty"><h3>No charges yet</h3><p>Type a section number in the box above and press Enter. The sentence updates as you go.</p></div>}
    </>
  );
}

/** The triad behind the Low / Mid / Up buttons, with an attempt's halving or its own term. */
export function triadFor(c: Count, row: Offense): Record<TermChoice, string> | null {
  let p: Punishment | null | undefined = parsePunishment(row.sentence, 'F');
  if (p?.kind === 'options') p = p.options[c.optionIndex ?? 0]?.p ?? p.options[0].p;
  let half = c.attempt === 'half';
  if (half && p && isRobbery2(row, p)) { p = ATTEMPTED_ROBBERY_2; half = false; }
  if (c.attempt === 'murder_unpremeditated' || c.attempt === 'life_offense' || (c.attempt === 'half' && p && ['indeterminate', 'lwop', 'death'].includes(p.kind))) { p = { kind: 'triad', low: 60, mid: 84, up: 108 }; half = false; }
  if (p?.kind !== 'triad') return null;
  const show = (m: number) => shortTerm(half ? scaleTerm(term(m), 1, 2) : term(m));
  return { low: show(p.low), mid: show(p.mid), up: show(p.up) };
}

function CountRow({ c, s, r, result, edit, open, setOpen }: { c: Count; s: Scenario; r: CountResult; result: Result; edit: Edit; open: boolean; setOpen: (v: boolean) => void }) {
  const [why, setWhy] = useState(false), [adding, setAdding] = useState(false), proof = useRef<HTMLSelectElement>(null);
  const charged = offenseById.get(c.offenseId)!, set = (patch: Partial<Count>) => edit(patchCount(s, c.id, patch));
  const attempt = c.attempt !== 'none' && c.attempt !== 'builtin', name = `${attempt ? '664/' : ''}${charged.code} ${charged.section}`;
  const resolved = r.resolved, choice = resolved.kind === 'determinate' ? resolved.choice : null, triad = choice ? triadFor(c, charged) : null;
  const punishment = r.felony || charged.severity === 'M' ? parsePunishment(charged.sentence, charged.severity === 'M' ? 'M' : 'F') : null;
  const murder = r.felony && isMurder(charged) && !attempt, rows = c.reduced17b ? misdemeanorRows(charged) : [];
  const warnings = result.warnings.filter(w => w.countId === c.id), k = r.classification;
  const showProof = () => { setOpen(true); requestAnimationFrame(() => proof.current?.focus()); };
  const pills: [string, string][] = [
    ...(k.serious.length ? [['Serious', `Serious: ${k.serious.map(x => `${x.text} (${x.cite})`).join('; ')}`] as [string, string]] : r.felony && charged.serious === 'C' ? [['Serious if proved', `Serious only if proved. ${charged.notes.serious ?? ''}`] as [string, string]] : []),
    ...(k.violent.length ? [['Violent', `Violent: ${k.violent.map(x => `${x.text} (${x.cite})`).join('; ')}`] as [string, string]] : r.felony && charged.violent === 'C' ? [['Violent if proved', `Violent only if proved. ${charged.notes.violent ?? ''}`] as [string, string]] : []),
    ...(k.serious.length || k.violent.length ? [['Strike', 'A conviction is a strike in a later case (PC 667(d)(1))'] as [string, string]] : []),
    ...(k.superStrike ? [['Super-strike', `Super-strike. ${charged.notes.super ?? ''}`] as [string, string]] : []),
    ...(r.felony && charged.pc1170h ? [['1170(h)', 'County jail felony, unless something in the case bars it'] as [string, string]] : []),
    ...(k.sexReg ? [['PC 290', `Sex-offender registration. ${charged.notes.sexreg ?? ''}`] as [string, string]] : charged.sexReg === 'C' ? [['PC 290 if proved', `Registration only if proved. ${charged.notes.sexreg ?? ''}`] as [string, string]] : []),
    ...(charged.wobbler ? [['Wobbler', 'Wobbler: PC 17(b) can reduce it'] as [string, string]] : []),
  ];
  return (
    <li className={r.role === 'not_convicted' ? 'count off' : 'count'}>
      <div className="line-item">
        <span className="no"><span className="sr">Count </span>{c.n}</span>
        <div className="what">
          <h3>{name}</h3> <span className="desc">{charged.desc}</span>
          <span className="tags"><span className="tag">{r.felony ? 'Felony' : 'Misdemeanor'}</span>{pills.map(([t, title]) => <span key={t} className="tag" title={title}>{t}</span>)}</span>
          {murder && <Pick label="Murder term" value={c.murderTerm ?? ''} options={[['', 'Choose…'], ['15L', '15 to life'], ['20L', '20 to life'], ['25L', '25 to life'], ['LWOP', 'Life without parole'], ['DEATH', 'Death']]} onChange={v => set({ murderTerm: v || undefined })} />}
          {!murder && r.felony && punishment?.kind === 'options' && !OWN_ATTEMPT_TERM.includes(c.attempt) && <Pick label="Punishment" value={c.optionIndex === undefined ? '' : `${c.optionIndex}`} options={[['', 'Choose…'], ...punishment.options.map((o, i) => [`${i}`, o.label] as const)]} onChange={v => set({ optionIndex: v === '' ? undefined : +v })} />}
          {punishment?.kind === 'manual' && <ManualTerm label={`Term to use (Open P.C.: ${charged.sentence || 'none listed'})`} value={c.manualTerm} onChange={manualTerm => set({ manualTerm })} />}
          {rows.length > 1 && <Pick label="Misdemeanor row" value={c.misdemeanorRowId ?? ''} options={[['', 'Choose…'], ...rows.map(o => [o.id, `${o.desc}: ${o.sentence}`] as const)]} onChange={v => set({ misdemeanorRowId: v || undefined })} />}
        </div>
        <div className="controls">
          <div className="pick">
            {triad && choice && <TermPicker label={`Term, count ${c.n}`} terms={triad} value={choice} locked={!upperAllowed(c.upperBasis, s)} onPick={v => set({ choice: v })} onLocked={showProof} />}
            {resolved.kind === 'misdemeanor' && <label className="days"><input type="number" min={0} aria-label={`Days, count ${c.n}`} value={c.misdemeanorDays ?? ''} placeholder={`${resolved.days}`} onChange={e => set({ misdemeanorDays: e.target.value === '' ? undefined : Math.max(0, Math.floor(+e.target.value)) })} /> days</label>}
            {!triad && resolved.kind !== 'misdemeanor' && <span className="muted fixed">{resolved.kind === 'unresolved' ? 'Needs your input' : 'No choice of term'}</span>}
          </div>
          <div className="runs">
            <Pick<Mode> hidden label={`How count ${c.n} runs`} value={c.mode} options={r.felony ? MODES : MODES.filter(([m]) => m !== 'FULL_TERM_CS' || c.mode === m)} onChange={v => v && set({ mode: v })} />
            {c.mode === 'FULL_TERM_CS' && r.felony && <Pick hidden label={`Statute for the full term, count ${c.n}`} value={c.fullTermReason ?? ''} options={[['', 'Statute…'], ['667.6(c)', 'PC 667.6(c)'], ['667.6(d)', 'PC 667.6(d)'], ['1170.1(c)', 'PC 1170.1(c)'], ['1170.15', 'PC 1170.15']]} onChange={v => set({ fullTermReason: v || undefined })} />}
          </div>
        </div>
        <button className={`result ${r.role}`} aria-expanded={why} title={`${ROLE[r.role].name}. Show how this was worked out`} onClick={() => setWhy(!why)}>
          <span className="sr">Why? Count {c.n}: </span><b>{countTerm(r, result)}</b><span>{ROLE[r.role].badge}<Icon name="down" /></span></button>
        <div className="acts">
          <button className="quiet" aria-expanded={open} aria-label={`Details, count ${c.n}`} onClick={() => setOpen(!open)}>Details</button>
          <button className="icon-button" title="Remove charge" aria-label={`Remove count ${c.n}`} onClick={() => edit(removeCount(s, c.id), `Removed count ${c.n}, ${name}.`)}><Icon name="trash" /></button>
        </div>
      </div>
      {(why || warnings.length > 0 || open) && (
        <div className="under">
          {warnings.length > 0 && <Warnings list={warnings} />}
          {why && <div className="inset"><Steps steps={result.steps.filter(x => x.countId === c.id)} /></div>}
          {open && <Details c={c} s={s} r={r} charged={charged} set={set} edit={edit} proofRef={proof} />}
        </div>)}
      {c.enhancements.length > 0 && <ul className="enhancements" aria-label={`Enhancements on count ${c.n}`}>{c.enhancements.map(e => <EnhancementRow key={e.id} e={e} c={c} s={s} edit={edit} />)}</ul>}
      {(r.felony || c.enhancements.length > 0) && (
        <div className="under">
          {adding ? <Combo<EnhancementDef> openOnFocus autoFocus onLeave={() => setAdding(false)} label={`Add enhancement to count ${c.n}`} placeholder="12022.53, gang, GBI"
            search={q => searchEnhancements(q, charged, c.enhancements.map(e => e.catalogId))} itemKey={d => d.id} onAdd={d => set({ enhancements: [...c.enhancements, newEnhancement(d)] })}
            render={d => <><b>{cite(d.id)}</b> <span>{offenseById.get(d.id)!.desc}</span> <span className="muted">{termText(d.term)}{appliesTo(d, charged) ? '' : ', not listed for this charge'}</span></>}
            empty={q => (/667(a|\(a|\.5)/.test(q) ? 'Add this under Priors.' : `No enhancement matches "${q}".`)} />
            : <button className="quiet add-enh" aria-label={`Add enhancement to count ${c.n}`} onClick={() => setAdding(true)}><Icon name="plus" />Add enhancement</button>}
        </div>)}
    </li>
  );
}

function ManualTerm({ label, value, onChange }: { label: string; value?: Count['manualTerm']; onChange: (t: Count['manualTerm']) => void }) {
  const put = (patch: { months?: number; days?: number }) => { const t = { months: value?.months ?? 0, days: value?.days ?? 0, ...patch }; onChange(t.months || t.days ? t : undefined); };
  const n = (v: string) => Math.max(0, Math.floor(+v || 0));
  return (
    <span className="field"><span>{label}</span><span className="days">
      <input type="number" min={0} aria-label="Months" value={value?.months || ''} onChange={e => put({ months: n(e.target.value) })} /> months
      <input type="number" min={0} aria-label="Days" value={value?.days || ''} onChange={e => put({ days: n(e.target.value) })} /> days</span></span>);
}

function Proof({ label, value, s, onChange, edit, selectRef }: { label: string; value: ProofBasis; s: Scenario; onChange: (v: ProofBasis) => void; edit: Edit; selectRef?: React.Ref<HTMLSelectElement> }) {
  const on = s.factors.aggravating.includes(BARE_PRIOR);
  return (
    <div>
      <Pick<ProofBasis> label={label} value={value} options={PROOF} selectRef={selectRef} onChange={v => onChange(v || 'none')} />
      {value === 'certified_record_fact_of_conviction' && (
        <Check checked={on} onChange={v => edit({ ...s, factors: { ...s.factors, aggravating: v ? [...s.factors.aggravating, BARE_PRIOR] : s.factors.aggravating.filter(x => x !== BARE_PRIOR) } })}>
          The only fact relied on is that a prior conviction exists ({BARE_PRIOR}). A record can't prove more than that (People v. Wiley).</Check>)}
    </div>);
}

function Details({ c, s, r, charged, set, edit, proofRef }: { c: Count; s: Scenario; r: CountResult; charged: Offense; set: (p: Partial<Count>) => void; edit: Edit; proofRef: React.Ref<HTMLSelectElement> }) {
  const proved = c.conditionalProved, notes = Object.entries(charged.notes);
  const conditional = ([['serious', 'serious', 'Serious felony'], ['violent', 'violent', 'Violent felony'], ['sexReg', 'sexreg', 'PC 290 registration']] as const).filter(([f]) => charged[f] === 'C');
  return (
    <div className="inset details">
      <div className="row">
        <label className="field narrow"><span>Count number</span><input type="number" min={1} value={c.n} onChange={e => { const n = Math.floor(+e.target.value); if (n >= 1) set({ n }); }} /></label>
        <Pick<Count['status']> label="Status" value={c.status} options={[['convicted', 'Convicted or assumed'], ['charged', 'Charged only'], ['dismissed', 'Dismissed']]} onChange={v => v && set({ status: v })} />
        {r.felony && <Proof label="How the upper-term facts were proved" value={c.upperBasis} s={s} edit={edit} selectRef={proofRef} onChange={upperBasis => set({ upperBasis })} />}
      </div>
      <div className="checks">
        {r.felony && <Check checked={c.lowTermFactors} title="Trauma, youth under 26, or intimate-partner violence or trafficking that contributed" onChange={on => set({ lowTermFactors: on })}>Low-term factor contributed, PC 1170(b)(6)</Check>}
        {r.felony && <Check checked={!!c.mandatoryConsecutive} onChange={on => set({ mandatoryConsecutive: on || undefined })}>Different occasion and different facts: consecutive if there is a strike, PC 667(c)(6)-(7)</Check>}
        {r.felony && <Check checked={!!c.principalOverride} onChange={on => edit(setPrincipal(s, on ? c.id : null))}>Make this the principal term</Check>}
        {(c.attempt === 'murder_premeditated') && <Check checked={!!c.protectedVictim} onChange={on => set({ protectedVictim: on || undefined })}>Victim was a peace officer, firefighter or custodial officer, PC 664(e), (f)</Check>}
        {conditional.map(([f, note, label]) => <Check key={f} checked={!!proved[f]} onChange={on => set({ conditionalProved: { ...proved, [f]: on } })}>{label} proved{charged.notes[note] ? `: ${charged.notes[note]}` : ''}</Check>)}
      </div>
      {notes.length > 0 && <ul className="muted small">{notes.map(([n, t]) => <li key={n}>{t}</li>)}</ul>}
      <label className="field"><span>Notes</span><input value={c.notes ?? ''} onChange={e => set({ notes: e.target.value || undefined })} /></label>
    </div>
  );
}

function EnhancementRow({ e, c, s, edit }: { e: EnhancementOnCount; c: Count; s: Scenario; edit: Edit }) {
  const [showProof, setShowProof] = useState(false), proof = useRef<HTMLSelectElement>(null);
  const own = enhancementById.get(e.catalogId)!, d = (e.stepDownTo && enhancementById.get(e.stepDownTo)) || own, t = d.term, lower = stepDowns(own);
  const set = (patch: Partial<EnhancementOnCount>) => edit(patchEnhancement(s, c.id, e.id, patch));
  const locked = !upperAllowed(e.aggravatorBasis, s), tiers = t.kind === 'tiers' || t.kind === 'alternativeScheme' ? t.tiers : null;
  const at = `${cite(own.id)}, count ${c.n}`;
  return (
    <li className={e.status === 'imposed' ? 'line-item enh' : 'line-item enh off'}>
      <div className="what"><b>{cite(own.id)}</b> <span className="desc">{offenseById.get(own.id)!.desc}</span>
        {own.ifProved && <Check checked={!!e.factProved} title={own.ifProved.serious ?? own.ifProved.violent} onChange={on => set({ factProved: on || undefined })}>{own.ifProved.label}</Check>}
        {lower.length > 0 && <Pick label="Step down to a lesser enhancement" value={e.stepDownTo ?? ''} options={[['', 'No'], ...lower.map(id => [id, `${cite(id)}: ${termText(enhancementById.get(id)!.term)}`] as const)]} onChange={v => set({ stepDownTo: v || undefined, choice: 'mid', tier: undefined })} />}
      </div>
      <div className="controls">
        <div className="pick">
          {t.kind === 'triad' && <TermPicker label={`Term, ${at}`} terms={{ low: `${t.low / 12}y`, mid: `${t.mid / 12}y`, up: `${t.up / 12}y` }} value={e.choice === 'up' && locked ? 'mid' : e.choice ?? 'mid'} locked={locked}
            onPick={choice => set({ choice })} onLocked={() => { setShowProof(true); requestAnimationFrame(() => proof.current?.focus()); }} />}
          {tiers && <Pick hidden label={`Term, ${at}`} value={e.tier === undefined ? '' : `${e.tier}`} options={[['', 'Choose a term…'], ...tiers.map((x, i) => [`${i}`, `${x.label}${x.months ? `: ${x.months / 12} years` : x.minYears && !x.label.includes('to life') ? `: ${x.minYears} to life` : ''}`] as const)]} onChange={v => set({ tier: v === '' ? undefined : +v })} />}
          {t.kind === 'perVictim' && <label className="days"><input type="number" min={1} max={t.max} aria-label={`Victims, ${at}`} value={e.victims ?? 1} onChange={x => set({ victims: Math.max(1, Math.floor(+x.target.value || 1)) })} /> victims</label>}
          {(t.kind === 'fixed' || t.kind === 'fixedIndeterminate') && <span className="fixed">{termText(t)}</span>}
          {t.kind === 'triad' && (showProof || (e.aggravatorBasis && e.aggravatorBasis !== 'none')) && <Proof label="How the facts were proved" value={e.aggravatorBasis ?? 'none'} s={s} edit={edit} selectRef={proof} onChange={aggravatorBasis => set({ aggravatorBasis })} />}
        </div>
        <div className="runs"><Pick<EnhancementOnCount['status']> hidden label={`Status, ${at}`} value={e.status} options={[['imposed', 'Imposed'], ['punishment_struck', 'Punishment struck'], ['dismissed', 'Dismissed'], ['stayed', 'Stayed']]} onChange={v => v && set({ status: v })} /></div>
      </div>
      <div className="acts"><button className="icon-button" title="Remove enhancement" aria-label={`Remove ${at}`} onClick={() => edit(patchCount(s, c.id, { enhancements: c.enhancements.filter(x => x.id !== e.id) }), `Removed ${at}.`)}><Icon name="trash" /></button></div>
    </li>
  );
}

const LEVEL = { block: 'Left out', warn: 'Check', info: 'Note' } as const;
export const Warnings = ({ list }: { list: Warning[] }) => (
  <ul className="warnings">{list.map((w, i) => <li key={i} className={w.level}><b>{LEVEL[w.level]}:</b> {w.text}{w.cite && <cite>{w.cite}</cite>}</li>)}</ul>);
