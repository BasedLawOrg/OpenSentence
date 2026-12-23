import { useEffect, useSyncExternalStore } from 'react';
import { caseName } from '../store/cases';
import { atRisk, useStore } from '../store/store';
import { CaseList } from './CaseList';
import './styles.css';

const onHash = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };

export function App() {
  const s = useStore();
  const hash = useSyncExternalStore(onHash, () => location.hash);
  const risk = atRisk(s);
  useEffect(() => {
    if (!risk) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', stop);
    return () => removeEventListener('beforeunload', stop);
  }, [risk]);
  if (!s.ready) return null;

  const id = /^#\/case\/(.+)$/.exec(hash)?.[1], current = s.cases.find(c => c.id === id);
  return (
    <>
      {(!s.persistent || s.saveFailed) && (
        <div className="page" style={{ paddingBottom: 0 }}><div className="banner" role="alert">
          <strong>{s.persistent ? 'A change could not be saved' : 'Storage unavailable'} — export before closing.</strong>
        </div></div>)}
      {current ? (
        <main className="page">
          <div className="bar"><button onClick={() => { location.hash = ''; }}>‹ Cases</button><h1>{caseName(current)}</h1></div>
          <p className="muted">{[current.caseNo, current.status].filter(Boolean).join(' · ')}</p>
          <p>The charges workspace comes in Phase 3.</p>
        </main>
      ) : <CaseList cases={s.cases} persistent={s.persistent} />}
    </>
  );
}
