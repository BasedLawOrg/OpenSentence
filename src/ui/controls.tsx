import { useId, useRef, useState, type ReactNode, type Ref } from 'react';
import type { ProofBasis, Step, Term, TermChoice } from '../engine/types';
import { Icon } from './icons';

/** Low / Middle / Upper. A locked Upper stays clickable so it can say why and take you to the proof setting. */
export function TermPicker({ label, terms, value, locked, onPick, onLocked }: {
  label: string; terms: Record<TermChoice, string>; value: TermChoice; locked: boolean; onPick: (c: TermChoice) => void; onLocked: () => void;
}) {
  return (
    <span className="seg terms" role="group" aria-label={label}>
      {([['low', 'Low'], ['mid', 'Mid'], ['up', 'Up']] as const).map(([c, text]) => {
        const lock = c === 'up' && locked;
        return (
          <button key={c} type="button" aria-pressed={value === c} className={lock ? 'locked' : undefined}
            title={lock ? 'Locked until the facts are stipulated, found by a jury, or found by the court after a waiver (PC 1170(b)(1)-(3)). Click to set how they were proved.' : terms[c]}
            aria-label={`${text} term, ${terms[c]}${lock ? ', locked. Set how the facts were proved' : ''}`} onClick={() => (lock ? onLocked() : onPick(c))}>
            <span>{lock && <Icon name="lock" />}{text}</span><small>{terms[c]}</small>
          </button>);
      })}
    </span>
  );
}

export const Check = ({ checked, onChange, children, title, name }: { checked: boolean; onChange: (on: boolean) => void; children: ReactNode; title?: string; name?: string }) => (
  <label className="check inline" title={title}><input type="checkbox" aria-label={name} checked={checked} onChange={e => onChange(e.target.checked)} /><span>{children}</span></label>);

/** A labeled dropdown. An empty value means "not chosen". `name` replaces the label for screen readers when several share it. */
export function Pick<T extends string>({ label, name, value, options, onChange, hidden, selectRef }: {
  label: string; name?: string; value: T | ''; options: (readonly [T | '', string])[]; onChange: (v: T | '') => void; hidden?: boolean; selectRef?: Ref<HTMLSelectElement>;
}) {
  const select = (
    <select ref={selectRef} aria-label={name ?? (hidden ? label : undefined)} value={value} onChange={e => onChange(e.target.value as T | '')}>
      {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
    </select>);
  return hidden ? select : <label className="field"><span>{label}</span>{select}</label>;
}

export const PROOF: [ProofBasis, string][] = [['none', 'Not proved'], ['stipulated', 'Stipulated'], ['jury', 'Found by a jury'], ['court_after_waiver', 'Found by the court after a waiver'], ['certified_record_fact_of_conviction', 'Certified record of a prior']];

/** A date. `name` replaces the visible label for screen readers when the label alone is ambiguous. */
export const DateField = ({ label, name, value, onChange }: { label: string; name?: string; value?: string; onChange: (v: string | undefined) => void }) => (
  <label className="field"><span>{label}</span><input type="date" aria-label={name} value={value ?? ''} onChange={e => onChange(e.target.value || undefined)} /></label>);

export function TermInput({ label, value, onChange }: { label: string; value?: Term; onChange: (t: Term | undefined) => void }) {
  const put = (patch: { months?: number; days?: number }) => { const t = { months: value?.months ?? 0, days: value?.days ?? 0, ...patch }; onChange(t.months || t.days ? t : undefined); };
  const n = (v: string) => Math.max(0, Math.floor(+v || 0));
  return (
    <span className="field"><span>{label}</span><span className="days">
      <input type="number" min={0} aria-label="Months" value={value?.months || ''} onChange={e => put({ months: n(e.target.value) })} /> months
      <input type="number" min={0} aria-label="Days" value={value?.days || ''} onChange={e => put({ days: n(e.target.value) })} /> days</span></span>);
}

/** A search box with a result list. Arrows move, Enter adds, Escape closes; the box stays focused so you can add another. */
export function Combo<T>({ label, placeholder, search, itemKey, render, onAdd, empty, openOnFocus, autoFocus, onLeave }: {
  label: string; placeholder: string; search: (q: string) => T[]; itemKey: (t: T) => string; render: (t: T) => ReactNode; onAdd: (t: T) => void;
  empty: (q: string) => string; openOnFocus?: boolean; autoFocus?: boolean;
  /** Focus left, or Escape was pressed on a closed list. */
  onLeave?: (escaped?: boolean) => void;
}) {
  const [q, setQ] = useState(''), [open, setOpen] = useState(false), [at, setAt] = useState(0);
  const id = useId(), box = useRef<HTMLUListElement>(null);
  const showing = open && (openOnFocus || q.trim() !== ''), items = showing ? search(q) : [];
  const move = (n: number) => { setAt(n); box.current?.children[n]?.scrollIntoView({ block: 'nearest' }); };
  const add = (t: T) => { onAdd(t); setQ(''); setAt(0); if (openOnFocus) setOpen(false); };
  return (
    <div className="combo"><Icon name="search" />
      <input type="text" role="combobox" aria-label={label} aria-expanded={showing} aria-controls={id} aria-autocomplete="list" autoComplete="off" spellCheck={false}
        aria-activedescendant={items.length ? `${id}-${at}` : undefined} placeholder={placeholder} value={q} autoFocus={autoFocus}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={() => { setOpen(false); onLeave?.(); }}
        onChange={e => { setQ(e.target.value); setAt(0); setOpen(true); }}
        onKeyDown={e => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!showing) setOpen(true);
            else if (items.length) move((at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length);
          } else if (e.key === 'Enter') { e.preventDefault(); if (items[at]) add(items[at]); }
          else if (e.key === 'Escape') { if (showing) setOpen(false); else onLeave?.(true); }
        }} />
      {/* Always present so aria-controls points at something. */}
      <ul id={id} ref={box} role="listbox" aria-label={label} hidden={!items.length}>
        {items.map((t, i) => (
          <li key={itemKey(t)} id={`${id}-${i}`} role="option" aria-selected={i === at} onMouseDown={e => e.preventDefault()} onClick={() => add(t)}>{render(t)}</li>))}
      </ul>
      {showing && !items.length && <p className="combo-empty muted small" role="status">{empty(q)}</p>}
    </div>
  );
}

/** An audit trail: what was done, the result, and the authority. */
export const Steps = ({ steps }: { steps: Step[] }) => (steps.length ? (
  <ul className="steps">{steps.map((s, i) => <li key={i}><span>{s.label}</span> <b>{s.value}</b><cite>{s.cite}</cite></li>)}</ul>
) : <p className="muted small">Nothing adds to this.</p>);
