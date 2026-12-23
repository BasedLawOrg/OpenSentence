import { useEffect, useSyncExternalStore } from 'react';
import { atRisk, useStore } from '../store/store';
import { CaseList } from './CaseList';
import { Workspace } from './Workspace';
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
      {current ? <Workspace key={current.id} c={current} /> : <CaseList cases={s.cases} persistent={s.persistent} />}
    </>
  );
}
