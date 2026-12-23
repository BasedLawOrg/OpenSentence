import { useEffect, useRef, useSyncExternalStore } from 'react';
import { atRisk, useStore } from '../store/store';
import { CaseList } from './CaseList';
import { focusHeading } from './Dialog';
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
  const id = /^#\/case\/(.+)$/.exec(hash)?.[1], current = s.cases.find(c => c.id === id), page = current?.id ?? '', last = useRef<string | null>(null);
  useEffect(() => {
    if (!s.ready) return;
    // No client name in the title: it would end up in the browser history.
    document.title = page ? 'Case · OpenSentence' : 'Cases · OpenSentence';
    if (last.current !== null && last.current !== page) focusHeading();
    last.current = page;
  }, [s.ready, page]);
  if (!s.ready) return null;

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
