import { CALCRIM_META } from '../data/calcrim';
import { ENHANCEMENTS } from '../data/enhancements';
import { OFFENSES, OPENPC_META } from '../data/openpc';

/** Phase 0 placeholder: shows that the data loads. The case list replaces it in Phase 2. */
export function App() {
  return (
    <main style={{ font: '16px/1.5 system-ui', maxWidth: 640, margin: '3rem auto', padding: '0 1rem' }}>
      <h1>OpenSentence</h1>
      <p>Data loaded. The calculator is not built yet.</p>
      <ul>
        <li>{OFFENSES.length.toLocaleString()} Open P.C. rows (data of {OPENPC_META.generated})</li>
        <li>{ENHANCEMENTS.length} enhancements</li>
        <li>{CALCRIM_META.count} CALCRIM instructions</li>
      </ul>
      <p><small>{CALCRIM_META.credit}</small></p>
    </main>
  );
}
