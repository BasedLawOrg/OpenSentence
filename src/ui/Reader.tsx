import { useEffect, useRef, useState } from 'react';
import { CALCRIM_CREDIT, elementListsOf, instructionByNum, suggestFor, type Instruction } from '../data/calcrim';
import { offenseById } from '../data/openpc';
import { instructionsForCount } from '../engine/instructions';
import type { Scenario } from '../engine/types';
import { addInstruction } from '../store/edit';
import { Icon } from './icons';
import { chargeName } from './why';

/** One instruction, or the elements of one count. `from` is the count to go back to. */
export type View = { num: string; from?: string } | { elements: string };
export type Show = (v: View) => void;

const PARTS = [['text', 'Instruction'], ['bench', 'Bench Notes'], ['authority', 'Authority'], ['lesser', 'Lesser Included'], ['related', 'Related Issues'], ['commentary', 'Commentary']] as const;

/** The instruction reader and the elements list share one dialog. */
export function Reader({ view, s, edit, show, onClose }: { view: View; s: Scenario; edit: (next: Scenario) => void; show: Show; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), top = useRef<HTMLHeadingElement>(null), id = 'num' in view ? view.num : view.elements;
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  useEffect(() => { top.current?.focus(); }, [id]);
  const from = 'num' in view ? view.from : undefined, back = s.counts.find(c => c.id === from), count = 'elements' in view ? s.counts.find(c => c.id === view.elements) : undefined;
  const i = 'num' in view ? instructionByNum.get(view.num) : undefined, o = count && offenseById.get(count.offenseId)!;
  return (
    <dialog ref={ref} className="reader" aria-labelledby="reader-title" onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === ref.current) onClose(); }}>
      <div className="reader-head">
        {back && <button className="quiet" onClick={() => show({ elements: back.id })}><Icon name="left" />Elements, count {back.n}</button>}
        <button className="quiet close" onClick={onClose}>Close</button>
        <h2 id="reader-title" ref={top} tabIndex={-1}>{i ? i.title : count && o ? `Elements of count ${count.n}: ${chargeName(count)}` : 'Not found'}</h2>
      </div>
      {i && <Text key={i.num} i={i} s={s} edit={edit} />}
      {count && o && <Elements nums={instructionsForCount(count)} loose={['base', 'none'].includes(suggestFor(o).tier)} read={num => show({ num, from: count.id })} />}
    </dialog>
  );
}

function Elements({ nums, loose, read }: { nums: string[]; loose: boolean; read: (num: string) => void }) {
  return (
    <div className="reader-body">
      {!nums.length && <p>No CALCRIM instruction matches this charge. Search all of them under Jury Instructions and add the ones that fit.</p>}
      {nums.length > 0 && loose && <p className="caution small">No instruction cites this exact section. These are the closest matches, so check that they fit.</p>}
      {nums.map(n => {
        const i = instructionByNum.get(n)!, lists = elementListsOf(i);
        return (
          <section key={n}>
            <h3>CALCRIM {n}: {i.title}</h3>
            {lists.map((l, k) => (
              <div key={k}><p className="muted small">{l.intro}</p>
                <ol className="elements">{l.items.map((e, j) => (
                  <li key={j}><span>{e.n}.</span><div>{e.note && <p className="muted small">{e.note}</p>}{e.text}{e.connector && <p className="connector">{e.connector}</p>}</div></li>))}</ol></div>))}
            {!lists.length && <p className="muted small">This instruction has no numbered elements.</p>}
            <button className="link" onClick={() => read(n)}>Read CALCRIM {n} in full</button>
          </section>);
      })}
      <Credit />
    </div>
  );
}

function Text({ i, s, edit }: { i: Instruction; s: Scenario; edit: (next: Scenario) => void }) {
  const [tab, setTab] = useState<(typeof PARTS)[number][0]>('text'), body = useRef<HTMLDivElement>(null);
  const has = s.counts.filter(c => instructionsForCount(c).includes(i.num)), can = s.counts.filter(c => !has.includes(c)), whole = s.instructions.extra.includes(i.num);
  return (
    <>
      <div className="reader-meta">
        <p className="muted small">{i.history}</p>
        <Credit num={i.num} source={i.source} />
        <div className="bar">
          <span className="seg" role="group" aria-label="Parts of the instruction">{PARTS.filter(([k]) => i[k]).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => { setTab(k); body.current?.scrollTo(0, 0); }}>{label}</button>))}</span>
          {(can.length > 0 || !whole) && (
            <select className="add-to" aria-label="Add this instruction to" value="" onChange={e => edit(addInstruction(s, e.target.value === 'all' ? null : e.target.value, i.num))}>
              <option value="">Add to…</option>
              {can.map(c => <option key={c.id} value={c.id}>Count {c.n}, {offenseById.get(c.offenseId)!.section}</option>)}
              {!whole && <option value="all">Whole case</option>}
            </select>)}
        </div>
        {(has.length > 0 || whole) && <p className="muted small" role="status">On the list for {[...has.map(c => `count ${c.n}`), ...(whole ? ['the whole case'] : [])].join(', ')}.</p>}
      </div>
      <div className="reader-body prose" ref={body} tabIndex={0} role="region" aria-label={PARTS.find(([k]) => k === tab)![1]}>{i[tab]}</div>
    </>
  );
}

const Credit = ({ num, source }: { num?: string; source?: Instruction['source'] }) => (
  <p className="muted small">{CALCRIM_CREDIT}{num ? `, CALCRIM No. ${num}` : ''}.{source && ` Text from the ${source === '2026' ? '2026 edition' : 'October 2026 supplement'}.`}</p>);
