import type { Result } from '../engine/calculate';

/** Consequences to check (plan section 5.12). Advisory. */
export const Flags = ({ result }: { result: Result }) => (result.counts.length ? (
  <ul className="card flags">{result.flags.map((f, i) => (
    <li key={`${f.id}-${i}`}>
      <b>{f.label}</b>
      <div><p>{f.detail}{f.confirm && <> <span className="tag">Attorney to confirm</span></>}</p><cite>{f.cite}</cite></div>
    </li>))}</ul>
) : <p className="muted small">Add a charge to see its consequences.</p>);
