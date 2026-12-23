import raw from './generated/openpc.json';

export type YNC = 'Y' | 'N' | 'C';
export interface Offense {
  id: string; code: string; section: string; base: string;
  severity: 'F' | 'M' | 'I' | 'E';
  wobbler: boolean; desc: string; sentence: string;
  expMax: { y: number; m: number; d: number } | null;
  pc1170h: boolean;
  strike: YNC; serious: YNC; violent: YNC; superStrike: YNC; sexReg: YNC;
  notes: Record<string, string>; cats: string[]; hasText: boolean;
}

export const OFFENSES = raw.offenses as unknown as Offense[];
export const OPENPC_META = raw.meta;
export const offenseById = new Map(OFFENSES.map(o => [o.id, o]));

/** Open P.C. code -> statute-text key prefix. Every prefix is checked against texts.json in the tests. */
export const TEXT_PREFIX: Record<string, string> = {
  PC: 'PEN', HS: 'HSC', VC: 'VEH', BP: 'BPC', WI: 'WIC', FG: 'FGC', EL: 'ELEC', CC: 'CORP', CI: 'CIV', HN: 'HNC',
  PR: 'PRC', GC: 'GOV', RT: 'RTC', LC: 'LAB', FA: 'FAC', UI: 'UIC', FC: 'FIN', MV: 'MVC', PU: 'PUC', SH: 'SHC',
  CP: 'CCP', WC: 'WAT', IC: 'INS', EC: 'EDC',
};
export const textKey = (o: Offense) => (TEXT_PREFIX[o.code] ? `${TEXT_PREFIX[o.code]}|${o.base}` : null);
/** Loaded on demand: the statute texts are several megabytes. */
export const loadTexts = async (): Promise<Record<string, string>> => (await import('./generated/texts.json')).default;
