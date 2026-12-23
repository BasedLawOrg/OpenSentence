/** Attorney overrides for suggested CALCRIM instructions, by Open P.C. id. These win over the automatic match.
 *  `only` replaces the list and sets its order; `add` goes first; `remove` drops automatic matches. */
export interface CalcrimOverride { only?: string[]; add?: string[]; remove?: string[] }

const MURDER_1 = { only: ['520', '521'] };
const ROBBERY = { only: ['1600', '1602'] };
const BURGLARY = { only: ['1700', '1701'] };
const GRAND_THEFT = { only: ['1800', '1801', '1804', '1805', '1806'] };

// Seeded in Phase 0; every entry awaits attorney review at Checkpoint 0.
export const CALCRIM_OVERRIDES: Record<string, CalcrimOverride> = {
  // PC 187: 521 (first degree) cites only PC 189, so the automatic match can't find it.
  'pc-9': MURDER_1, 'pc-15': MURDER_1, 'pc-4353': MURDER_1,
  // PC 211 and 459 rows: add the degree instruction.
  'pc-82': ROBBERY, 'pc-85': ROBBERY, 'pc-86': ROBBERY, 'pc-88': ROBBERY, 'pc-87': { only: ['1600', '1601', '1602'] },
  'pc-264': BURGLARY, 'pc-265': BURGLARY, 'pc-267': BURGLARY, 'pc-268': BURGLARY, 'pc-4356': BURGLARY,
  // Grand theft: the theft theories, plus 1801 for the degree.
  'pc-301': GRAND_THEFT, 'pc-314': GRAND_THEFT, 'pc-315': { only: ['1800', '1801'] }, 'pc-339': GRAND_THEFT, 'pc-341': GRAND_THEFT,
  // PC 207(a): simple kidnapping first; 1204 is only for a carjacking.
  'pc-38': { only: ['1215', '1201'] },
  // PC 182: 563 is only for conspiracy to commit murder.
  ...Object.fromEntries(['pc-2519', 'pc-2520', 'pc-2521', 'pc-2540', 'pc-2541', 'pc-2545'].map(id => [id, { remove: ['563'] }])),
  // Sections no instruction cites: the closest general one.
  'pc-583': { only: ['1804'] },          // PC 532(a) false pretenses
  'pc-1141': { only: ['1750'] },         // PC 496d(a) receiving a stolen vehicle
  'pc-255': { only: ['460', '1830'] },   // PC 524 attempted extortion
  // PC 242 rows DOJ uses for aggravated battery.
  'pc-129': { only: ['925'] }, 'pc-143': { only: ['945', '926'] }, 'pc-144': { only: ['945', '926'] },
};
