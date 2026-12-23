// Checkpoint 5: two made-up cases to import and print. The first is golden test 1.
import { writeFileSync } from 'node:fs';
import { count, enh, prior, ROW, scenario } from '../src/engine/__tests__/build';
import { OFFENSES } from '../src/data/openpc';
import type { Case } from '../src/engine/types';
import { exportCases } from '../src/store/transfer';
import { checkCases } from '../src/store/validate';

const misd = (days: number) => OFFENSES.find(o => o.severity === 'M' && o.sentence === `1-${days} DA JAIL`)!.id;
const at = '2026-12-23T00:00:00.000Z';
export const checkpointCases = (): Case[] => {
  const baseline = scenario([
    count(1, ROW.volManslaughter, { attempt: 'half', choice: 'low', enhancements: [enh('12022_5_a', { choice: 'low' }), enh('12022_7_a')] }),
    count(2, ROW.minorGun), count(3, ROW.ccw), count(4, ROW.ammo), count(5, misd(180)), count(6, misd(365)),
  ], { id: 'checkpoint5-s1', name: 'Golden baseline', priors: [prior(1)], updatedAt: at });
  const charged = scenario([
    count(1, ROW.robbery2, { choice: 'up', upperBasis: 'stipulated', offenseDate: '2026-02-14', group654: 'A', enhancements: [enh('12022_53_b')] }),
    count(2, ROW.adw, { offenseDate: '2026-02-14', mode: 'STAYED_654', group654: 'A' }), count(3, ROW.burglary1, { offenseDate: '2026-01-20' }), count(4, ROW.receiving, { mode: 'CC' }),
  ], {
    id: 'checkpoint5-s2', name: 'As charged', dob: '2002-06-01', sentencingDate: '2027-02-01', priors: [prior(1, { allege667a: true, date: '2021-05-04' })], updatedAt: at,
    custody: { mode: 'dates', periods: [{ from: '2026-02-15', to: '2026-02-18' }, { from: '2026-06-01' }], days: [] },
    factors: { aggravating: ['CRC 4.421(a)(2)', 'CRC 4.421(b)(1)'], mitigating: ['CRC 4.423(b)(3)', 'CRC 4.423(b)(6)'], lowTerm: ['PC 1170(b)(6)(B)'], mit1385c: ['PC 1385(c)(2)(E)'], notes: 'Made-up case for checking the printed report.', proof: { 'CRC 4.421(a)(2)': 'stipulated', 'CRC 4.421(b)(1)': 'jury' } },
  });
  const offer = { ...charged, id: 'checkpoint5-s3', name: 'Offer', priors: [prior(1, { romeroCountIds: ['c1', 'c2'] })],
    counts: [count(1, ROW.robbery2, { offenseDate: '2026-02-14' }), count(2, ROW.burglary2, { offenseDate: '2026-01-20' })] };
  const make = (id: string, last: string, first: string, caseNo: string, scenarios: Case['scenarios']): Case => ({ id, last, first, caseNo, status: 'Open', createdAt: at, scenarios, activeScenarioId: scenarios[0].id });
  return checkCases([make('checkpoint5-a', 'Doe', 'Jane', 'SYNTH-001', [baseline]), make('checkpoint5-b', 'Roe', 'Sam', 'SYNTH-002', [charged, offer])]);
};
writeFileSync('docs/checkpoint-5.opensentence.json', await exportCases(checkpointCases()));
console.log('Wrote docs/checkpoint-5.opensentence.json. Import it, then use "Create reports".');
