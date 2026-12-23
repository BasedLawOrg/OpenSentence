import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CALCRIM_CREDIT, elementListsOf, instructionByNum } from '../data/calcrim';
import { AGGRAVATING, LOW_TERM, MIT_1385C, MITIGATING, type Factor } from '../data/factors';
import { loadTexts, offenseById, OPENPC_META } from '../data/openpc';
import { punishmentTexts, statutesFor, type StatuteText } from '../data/punishmentText';
import { calculate, type Result } from '../engine/calculate';
import { custodyEnd, periodDays } from '../engine/credits';
import { DateMath } from '../engine/dates';
import { instructionsForCount, scenarioInstructions } from '../engine/instructions';
import { fmtTerm } from '../engine/terms';
import type { Case, Count, Scenario } from '../engine/types';
import { caseName } from '../store/cases';
import { Warnings } from '../ui/Charges';
import { PROOF, Steps } from '../ui/controls';
import { Flags } from '../ui/Flags';
import { Icon } from '../ui/icons';
import { chargeName, missingText, PLACE, totalText } from '../ui/why';
import { paginate } from './paginate';
import { incarcerationRows, totals, type ReportOptions, type Section } from './sections';

interface Item { s: Scenario; r: Result }
const days = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'day' : 'days'}`, long = (d: Date) => DateMath.fmtLong(d);
const iso = (v?: string) => { const d = DateMath.parse(v); return d ? DateMath.fmtShort(d) : 'Not entered'; };

/** The report on screen, ready to print. Only this shows on paper; the case screen is hidden behind it. */
export function Report({ c, options, onClose }: { c: Case; options: ReportOptions; onClose: () => void }) {
  const needsTexts = options.sections.some(x => x === 'punishment' || x === 'statutes');
  const [texts, setTexts] = useState<Record<string, string> | null>(null), [failed, setFailed] = useState(false), head = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (needsTexts) loadTexts().then(setTexts, () => setFailed(true)); }, [needsTexts]);
  useEffect(() => { scrollTo(0, 0); head.current?.focus({ preventScroll: true }); }, []);
  // The title is the suggested name of the PDF.
  useEffect(() => { const before = document.title; document.title = 'Sentencing report'; return () => { document.title = before; }; }, []);
  const wait = needsTexts && !texts, source = useRef<HTMLDivElement>(null), pages = useRef<HTMLDivElement>(null), [count, setCount] = useState(0);
  useLayoutEffect(() => { if (!wait) setCount(paginate(source.current!, pages.current!)); }, [wait, c, options]);
  return (
    <div className="report">
      <div className="report-bar">
        <button className="quiet" onClick={onClose}><Icon name="left" />Back to case</button>
        <h1 ref={head} tabIndex={-1}>Report</h1>
        <span className="muted small">{failed ? 'The statute texts could not be loaded.' : wait ? 'Loading statute texts…' : `${count} ${count === 1 ? 'page' : 'pages'}, Letter size. To save a PDF, choose "Save as PDF" in the print window.`}</span>
        <button className="primary" disabled={wait} onClick={() => print()}>Print</button>
      </div>
      {!wait && <div ref={source} hidden><ReportPages c={c} options={options} texts={texts ?? {}} /></div>}
      <div ref={pages} className="pages" />
    </div>
  );
}

/** One run of pages. `paginate` copies it onto paper and repeats the footer. */
const Sheet = ({ name, printed, children }: { name: string; printed: string; children: ReactNode }) => (
  <div className="sheet-src">
    {children}
    <div className="foot"><span>{name}</span><span>Printed {printed}</span><span>Open P.C. data {OPENPC_META.generated}</span><span>CALCRIM 2026 ed., Oct. 2026 supp.</span><b>Estimate. Verify against current law.</b></div>
  </div>);

/** Paragraphs, so a long text can break between pages. */
const Prose = ({ text, by = /\n{2,}/ }: { text: string; by?: RegExp }) => <>{text.split(by).filter(p => p.trim()).map((p, i) => <p key={i} className="pre">{p}</p>)}</>;

export function ReportPages({ c, options, texts, today = DateMath.today() }: { c: Case; options: ReportOptions; texts: Record<string, string>; today?: Date }) {
  const items = useMemo(() => c.scenarios.filter(s => options.scenarioIds.includes(s.id)).map((s): Item => ({ s, r: calculate(s, { today }) })), [c, options, +today]);
  const printed = DateMath.fmtShort(today), names = items.map(x => x.s.name).join(', '), on = (x: Section) => options.sections.includes(x);
  // Long texts print once, however many scenarios share them.
  const counts = items.flatMap(x => x.s.counts).filter(k => k.status !== 'dismissed'), rows = counts.map(k => offenseById.get(k.offenseId)!);
  const enhancements = counts.flatMap(k => k.enhancements.filter(e => e.status !== 'dismissed').map(e => offenseById.get(e.catalogId)!));
  const nums = [...new Set([...counts.flatMap(instructionsForCount), ...items.flatMap(x => scenarioInstructions(x.s))])].sort((a, b) => parseInt(a, 10) - parseInt(b, 10) || a.localeCompare(b));
  return (
    <>
      {on('cover') && <Sheet name={names} printed={printed}><Cover c={c} items={items} printed={printed} /></Sheet>}
      {items.map(({ s, r }) => {
        const sheet = (section: Section, body: ReactNode) => on(section) && <Sheet name={s.name} printed={printed}>{body}</Sheet>;
        return (
          <div key={s.id}>
            {sheet('summary', <IncarcerationSummary s={s} r={r} />)}
            {sheet('steps', <><Title s={s}>Calculation steps</Title><StepList s={s} r={r} /></>)}
            {sheet('custody', <CustodyAndRelease s={s} r={r} today={today} />)}
            {sheet('flags', <><Title s={s}>Flags</Title><p>Consequences to check. Advisory only.</p><Flags result={r} /></>)}
            {sheet('factors', <FactorList s={s} r={r} />)}
            {sheet('elements', <Elements s={s} />)}
          </div>);
      })}
      {/* One sheet for each instruction, so any of them can be pulled out. */}
      {on('instructions') && nums.map((n, i) => <Sheet key={n} name={names} printed={printed}>{i === 0 && <h2 className="title">Jury instructions</h2>}<InstructionText num={n} notes={options.benchNotes} /></Sheet>)}
      {on('instructions') && !nums.length && <Sheet name={names} printed={printed}><h2 className="title">Jury instructions</h2><p>No instructions are on the list.</p></Sheet>}
      {on('punishment') && <Sheet name={names} printed={printed}><Punishment counts={counts} texts={texts} /></Sheet>}
      {on('statutes') && <Sheet name={names} printed={printed}><h2 className="title">Statute text</h2><p>As in Open P.C. Subdivision breaks come from that data.</p><Statutes list={statutesFor([...rows, ...enhancements], texts)} /></Sheet>}
      {options.cdcr && items.map(({ s, r }) => <Sheet key={s.id} name={s.name} printed={printed}><Cdcr s={s} r={r} /></Sheet>)}
    </>
  );
}

const Title = ({ s, children }: { s: Scenario; children: ReactNode }) => <><h2 className="title">{children}</h2><p className="scenario-name">Scenario: {s.name}</p></>;
const Facts = ({ rows }: { rows: (readonly [string, ReactNode, boolean?])[] }) => (
  <table className="kv"><tbody>{rows.map(([k, v, strong]) => <tr key={k} className={strong ? 'strong' : undefined}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody></table>);

function Cover({ c, items, printed }: { c: Case; items: Item[]; printed: string }) {
  return (
    <div className="cover">
      <h1>Sentencing report</h1>
      <p className="who">{caseName(c)}</p>
      {c.caseNo && <p>Case number {c.caseNo}</p>}
      <table className="grid"><thead><tr><th>Scenario</th><th>Total sentence</th><th>Confinement</th><th>Sentencing date</th></tr></thead>
        <tbody>{items.map(({ s, r }) => <tr key={s.id}><td>{s.name}</td><td><b>{totalText(r)}</b>{missingText(r) && <p>{missingText(r)}</p>}</td><td>{PLACE[r.confinement.place]}</td><td>{iso(s.sentencingDate)}</td></tr>)}</tbody></table>
      <p>Printed {printed}.</p>
      <p><b>This is an estimate for attorney use. Verify every figure against current law.</b></p>
      <p>Charge data and statute text: Open P.C., {OPENPC_META.generated}. Jury instructions: {CALCRIM_CREDIT}.</p>
    </div>);
}

function IncarcerationSummary({ s, r }: Item) {
  const cell = (row: ReturnType<typeof incarcerationRows>[number], k: 'low' | 'mid' | 'up') => <td>{row.terms && (row.choice === k ? <b className="picked">{row.terms[k]}</b> : row.terms[k])}</td>;
  const missing = missingText(r);
  return (
    <>
      <Title s={s}>Incarceration summary</Title>
      <table className="grid incarceration">
        <thead><tr>{['#', 'Section', 'Description', 'Status', 'P/S', 'Low', 'Mid', 'Upper', 'CS/CC', 'Term'].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{incarcerationRows(s, r).map(x => (
          <tr key={x.key} className={x.enhancement ? 'enh' : undefined}><td>{x.n}</td><td>{x.section}</td><td>{x.desc}</td><td>{x.status}</td><td>{x.ps}</td>{cell(x, 'low')}{cell(x, 'mid')}{cell(x, 'up')}<td>{x.run}</td><td><b>{x.term}</b></td></tr>))}</tbody>
      </table>
      {!s.counts.length && <p>No charges.</p>}
      <p className="note">The term used is underlined. Low, Mid and Upper are before any strike; Term is what the line counts for, after strikes and any one-third reduction. CS consecutive, CC concurrent, 654 stayed, P principal, S subordinate.</p>
      {missing && <p><b>{missing}</b></p>}
      <Facts rows={[...totals(r), ['Place of confinement', PLACE[r.confinement.place]], ['Prop 57 (advisory)', r.prop57 ? (r.prop57.eligible ? 'Eligible' : 'Not eligible') : '—']]} />
      {s.priors.length > 0 && (
        <>
          <h3>Priors</h3>
          <table className="grid"><thead><tr><th>Offense</th><th>Date</th><th>Alleged as</th><th>Dismissed</th></tr></thead><tbody>{s.priors.map(p => (
            <tr key={p.id}><td>{p.section}{p.juvenile && ' (juvenile)'}</td><td>{iso(p.date)}</td>
              <td>{[p.isSuperStrike ? 'Super-strike' : p.isStrike && 'Strike', p.isSeriousOrViolent && 'Serious or violent', p.allege667a && 'PC 667(a)', p.allege6675a && 'PC 667.5(a)', p.allege6675b && 'PC 667.5(b)'].filter(Boolean).join(', ') || '—'}</td>
              <td>{[p.romeroCountIds.length > 0 && `Romero, count ${s.counts.filter(k => p.romeroCountIds.includes(k.id)).map(k => k.n).join(', ')}`, p.sb1393Dismissed && 'SB 1393'].filter(Boolean).join('; ') || '—'}</td></tr>))}</tbody></table>
        </>)}
      {r.warnings.length > 0 && <><h3>Points to check</h3><Warnings list={r.warnings.map(w => { const n = r.counts.find(k => k.id === w.countId)?.n; return n === undefined ? w : { ...w, text: `Count ${n}: ${w.text}` }; })} /></>}
    </>);
}

function StepList({ s, r }: Item) {
  // The CDCR range is advisory and prints only on its own page.
  const general = r.steps.filter(x => !x.countId && !(r.cdcr && x.part === 'release'));
  return (
    <>
      {s.counts.map(c => { const steps = r.steps.filter(x => x.countId === c.id); return steps.length > 0 && <section key={c.id}><h3>Count {c.n}: {chargeName(c)}</h3><Steps steps={steps} /></section>; })}
      {general.length > 0 && <section><h3>Whole case</h3><Steps steps={general} /></section>}
    </>);
}

function CustodyAndRelease({ s, r, today }: Item & { today: Date }) {
  const { credits, release: jail } = r, c = s.custody, end = custodyEnd(s, today), dated = !!DateMath.parse(s.sentencingDate), t = jail ?? r.cdcr;
  const rows = c.mode === 'dates' ? c.periods.filter(p => p.from || p.to).map(p => { const n = periodDays(p, end); return [`${iso(p.from)} to ${p.to ? iso(p.to) : dated ? 'sentencing' : 'today'}`, n === null ? 'Left out' : days(n)] as const; })
    : c.days.filter(Boolean).map((d, i) => [`Period ${i + 1}`, days(d)] as const);
  return (
    <>
      <Title s={s}>Custody credits and release date</Title>
      <h3>Presentence credit</h3>
      {rows.length > 0 && <table className="grid"><thead><tr><th>Custody period</th><th>Days</th></tr></thead><tbody>{rows.map(([a, b], i) => <tr key={i}><td>{a}</td><td>{b}</td></tr>)}</tbody></table>}
      <Facts rows={[['Actual days', days(credits.actual)], [`Conduct credit at ${credits.tier.label}`, days(credits.conduct)], ['Presentence credit', days(credits.total), true]]} />
      <p className="note">{credits.rule}. <cite>{credits.cite}</cite></p>
      <h3>Release date</h3>
      {t ? <Facts rows={[
        ['Sentencing date', `${long(t.start)}${dated ? '' : ' (today; none entered)'}`], [`Term${jail && s.mandatorySupervision ? ' in custody' : ''}, ending ${DateMath.fmtShort(t.termEnd)}`, days(t.termDays)], ['Presentence credit', `− ${days(credits.total)}`], ['Balance', days(t.rest), true],
        ...(jail && s.mandatorySupervision ? [['Mandatory supervision, PC 1170(h)(5)', fmtTerm(s.mandatorySupervision)] as const] : []),
        ...(jail ? [['Left to serve after sentencing', days(jail.serve)] as const, ['County jail release, estimated', long(jail.date), true] as const] : []),
      ]} /> : <p>{r.indeterminate.length ? 'Parole eligibility depends on the minimum term; not estimated.' : 'There is no determinate term to project.'}</p>}
      {t?.rest === 0 && <p>Presentence credit covers the whole term{t.excess > 0 ? `, with ${days(t.excess)} to spare` : ''}.</p>}
      {r.cdcr && <p className="note">State prison: credit after sentencing is set by CDCR, so no release date is given here.</p>}
    </>);
}

function FactorList({ s, r }: Item) {
  const f = s.factors, low = s.counts.filter(c => c.lowTermFactors && c.status === 'convicted');
  const list = (title: string, rows: Factor[], ids: string[], proof = false) => { const on = rows.filter(x => ids.includes(x.id)); return (
    <section><h3>{title}</h3>{on.length ? <ul className="bullets">{on.map(x => <li key={x.id}>{x.text} <cite>{x.cite}{x.calcrim && `; CALCRIM ${x.calcrim}`}</cite>{proof && <div>Proof: {PROOF.find(([k]) => k === (f.proof?.[x.id] ?? 'none'))![1]}</div>}</li>)}</ul> : <p>None selected.</p>}</section>); };
  return (
    <>
      <Title s={s}>Factors in aggravation and mitigation</Title>
      {list('Aggravating, CRC 4.421', AGGRAVATING, f.aggravating, true)}
      {list('Mitigating, CRC 4.423', MITIGATING, f.mitigating)}
      {list('Low-term factors, PC 1170(b)(6)', LOW_TERM, f.lowTerm)}
      {low.length > 0 && <p>Contributed to: count {low.map(c => c.n).join(', ')}.</p>}
      {list('Circumstances for dismissing an enhancement, PC 1385(c)(2)', MIT_1385C, f.mit1385c)}
      {r.banner1385 && <p className="note"><b>PC 1385(c):</b> {r.banner1385}</p>}
      {f.notes.trim() && <section><h3>Notes</h3><Prose text={f.notes} by={/\n+/} /></section>}
    </>);
}

function Elements({ s }: { s: Scenario }) {
  const counts = s.counts.filter(c => c.status !== 'dismissed');
  return (
    <>
      <Title s={s}>Elements</Title>
      {!counts.length && <p>No charges.</p>}
      {counts.map(c => { const nums = instructionsForCount(c); return (
        <section key={c.id}>
          <h3 className="count-head">Count {c.n}: {chargeName(c)}</h3>
          {!nums.length && <p>No CALCRIM instruction is on the list for this count.</p>}
          {nums.map(n => { const i = instructionByNum.get(n)!, lists = elementListsOf(i); return (
            <section key={n}><h4>CALCRIM No. {n}, {i.title}</h4>
              {lists.map((l, k) => <div key={k}><p className="lead">{l.intro}</p><ol className="elements">{l.items.map((e, j) => (
                <li key={j}><span>{e.n}.</span><div>{e.note && <p className="note">{e.note}</p>}{e.text}{e.connector && <p className="connector">{e.connector}</p>}</div></li>))}</ol></div>)}
              {!lists.length && <p>No numbered elements.</p>}</section>); })}
        </section>); })}
      <p className="note">{CALCRIM_CREDIT}.</p>
    </>);
}

function InstructionText({ num, notes }: { num: string; notes: boolean }) {
  const i = instructionByNum.get(num)!;
  return (
    <>
      <h3>CALCRIM No. {num}, {i.title}</h3>
      <p className="note">{CALCRIM_CREDIT}, CALCRIM No. {num}. {i.history}</p>
      <Prose text={i.text} />
      {notes && i.bench && <><h4>Bench Notes</h4><Prose text={i.bench} /></>}
      {notes && i.authority && <><h4>Authority</h4><Prose text={i.authority} /></>}
    </>);
}

/** Statute lines arrive as "(a)Any person"; a space after the subdivision reads better. */
const spaced = (t: string) => t.replace(/^((?:\([^()\s]{1,5}\))+)(?=\S)/gm, '$1 ');
const Statutes = ({ list }: { list: StatuteText[] }) => <>{list.map(x => <section key={x.key}><h3>{x.title}</h3>{x.text ? <Prose text={spaced(x.text)} by={/\n+/} /> : <p>Open P.C. has no text for this section.</p>}</section>)}</>;

function Punishment({ counts, texts }: { counts: Count[]; texts: Record<string, string> }) {
  const lines = new Map<string, { name: string; desc: string; sentence: string }>();
  for (const c of counts) for (const [id, name] of [[c.offenseId, chargeName(c)], ...c.enhancements.filter(e => e.status !== 'dismissed').map(e => { const o = offenseById.get(e.catalogId)!; return [o.id, `${o.code} ${o.section}`]; })]) {
    const o = offenseById.get(id)!; lines.set(`${id}${name}`, { name, desc: o.desc, sentence: o.sentence });
  }
  const separate = punishmentTexts(counts.map(c => offenseById.get(c.offenseId)!), counts.some(c => c.attempt !== 'none' && c.attempt !== 'builtin'), texts);
  return (
    <>
      <h2 className="title">Punishment text</h2>
      <table className="grid"><thead><tr><th>Section</th><th>Description</th><th>Punishment listed in Open P.C.</th></tr></thead>
        <tbody>{[...lines].map(([k, x]) => <tr key={k}><td>{x.name}</td><td>{x.desc}</td><td>{x.sentence || 'None listed'}</td></tr>)}</tbody></table>
      <p className="note">For an attempt, the punishment listed is for the completed offense.</p>
      {separate.length > 0 && <><p>Punishment set by a separate section:</p><Statutes list={separate} /></>}
    </>);
}

function Cdcr({ s, r }: Item) {
  const p = r.cdcr;
  return (
    <>
      <Title s={s}>CDCR projection</Title>
      <p className="advisory"><b>Advisory, not court-determined.</b> CDCR sets the credit group, can take credit away, and may award other credits not shown here.</p>
      {p ? <>
        <Facts rows={[['Term', days(p.termDays)], ['Presentence credit', `− ${days(r.credits.total)}`], ['Balance', days(p.rest), true], [`Earliest, ${p.rate.percent} credit throughout`, long(p.earliest), true], ['Latest, no credit', long(p.latest), true]]} />
        <p className="note">{p.violent ? 'Violent' : 'Nonviolent'} rate. <cite>Cal. Const., art. I, § 32(a)(2); {p.rate.cite}</cite>{p.verified ? ` Checked ${iso(p.verified)}.` : ' Not checked against the current regulation.'}</p>
        {r.misdemeanorDays > 0 && <p>The {days(r.misdemeanorDays)} of misdemeanor time are not in this range.</p>}
      </> : <p>{r.indeterminate.length ? 'Parole eligibility depends on the minimum term; not estimated.' : 'This scenario has no state prison term to project.'}</p>}
    </>);
}
