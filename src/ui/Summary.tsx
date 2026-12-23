import type { Result } from '../engine/calculate';
import { Steps } from './controls';
import { missingText, summaryLines, totalText } from './why';

/** The right rail: always visible, always current. */
export function Summary({ result }: { result: Result }) {
  return (
    <aside className="summary" aria-label="Sentence summary">
      <h2>Summary</h2>
      <p className="total" role="status">{totalText(result)}</p>
      {missingText(result) && <p className="error small" role="alert">{missingText(result)}</p>}
      {summaryLines(result).map(l => (
        <details key={l.id} className={l.strong ? 'line strong' : 'line'}>
          <summary><span>{l.label}</span><b>{l.value}</b><span className="why">Why?</span></summary>
          <Steps steps={l.steps} />
        </details>))}
      <p className="muted small">Estimate only. Verify against current law.</p>
    </aside>
  );
}
