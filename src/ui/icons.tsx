// One small line set, drawn on a 16px grid with a 1.5 stroke.
const PATHS = {
  down: 'M4 6.5 8 10.5 12 6.5', left: 'M9.5 4 5.5 8 9.5 12', plus: 'M8 3.5v9M3.5 8h9', search: 'M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM10.4 10.4 13.5 13.5',
  lock: 'M4.5 7.5h7a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1V8.500a1 1 0 0 1 1-1ZM5.500 7.500V5.500a2.500 2.500 0 0 1 5 0v2',
  trash: 'M3 4.500h10M6.500 4.500V3h3v1.500M4.500 4.500l.5 8.500h6l.5-8.500M6.800 7v3.500M9.200 7v3.500',
};
export const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg className={`icon ${name}`} viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>);
