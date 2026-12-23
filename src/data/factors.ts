/** Sentencing-factor checklists. Wording is shortened; the citation controls.
 *  CRC 4.421 and 4.423 read at courts.ca.gov on 2026-12-23 (4.421 last amended 2018-01-01, 4.423 on 2022-03-14). */
export interface Factor { id: string; cite: string; text: string; calcrim?: string }
const list = (prefix: string, rows: [string, string, string?][]): Factor[] =>
  rows.map(([sub, text, calcrim]) => ({ id: `${prefix}${sub}`, cite: `${prefix}${sub}`, text, ...(calcrim ? { calcrim } : {}) }));

/** The one thing a certified record can prove (People v. Wiley). Separate from (c), which covers any other factor. */
export const BARE_PRIOR = 'prior-conviction-fact';

export const AGGRAVATING: Factor[] = [...list('CRC 4.421', [
  ['(a)(1)', 'Great violence, great bodily harm or its threat, or other acts showing a high degree of cruelty, viciousness or callousness', '3224'],
  ['(a)(2)', 'Armed with or used a weapon', '3225'],
  ['(a)(3)', 'Particularly vulnerable victim', '3226'],
  ['(a)(4)', 'Induced others to take part, or held a position of leadership or dominance', '3227'],
  ['(a)(5)', 'Induced a minor to commit or assist in the crime', '3228'],
  ['(a)(6)', 'Threatened or dissuaded witnesses, suborned perjury, or otherwise illegally interfered with the judicial process', '3229'],
  ['(a)(7)', 'Convicted of other crimes that could have run consecutively but are being run concurrently'],
  ['(a)(8)', 'Planning, sophistication or professionalism', '3230'],
  ['(a)(9)', 'Attempted or actual taking or damage of great monetary value', '3231'],
  ['(a)(10)', 'Large quantity of contraband', '3232'],
  ['(a)(11)', 'Took advantage of a position of trust or confidence', '3233'],
  ['(a)(12)', 'Hate crime under PC 422.55, with no PC 422.75 enhancement imposed and not sentenced under PC 1170.8'],
  ['(b)(1)', 'Violent conduct that indicates a serious danger to society', '3234'],
  ['(b)(2)', 'Prior convictions or sustained juvenile petitions are numerous or increasingly serious', '3235'],
  ['(b)(3)', 'Served a prior term in prison or in county jail under PC 1170(h)'],
  ['(b)(4)', 'On probation, mandatory supervision, PRCS or parole when the crime was committed', '3237'],
  ['(b)(5)', 'Unsatisfactory prior performance on probation, mandatory supervision, PRCS or parole', '3238'],
  ['(c)', 'Other factor declared by statute, or reasonably related to the defendant or the crime'],
]), { id: BARE_PRIOR, cite: 'CRC 4.421(c)', text: 'The bare fact of a prior conviction, and nothing more' }];

export const MITIGATING = list('CRC 4.423', [
  ['(a)(1)', 'Passive participant or minor role'],
  ['(a)(2)', 'Victim initiated, willingly participated in, or provoked the incident'],
  ['(a)(3)', 'Unusual circumstance, such as great provocation, that is unlikely to recur'],
  ['(a)(4)', 'Coercion or duress, or conduct partially excusable for another reason that is not a defense'],
  ['(a)(5)', 'Induced by others to take part, with no apparent predisposition'],
  ['(a)(6)', 'Took care to avoid harm, deliberately took small amounts, or did and threatened no harm to the victim'],
  ['(a)(7)', 'Believed in a claim of right to the property, or mistakenly believed the conduct was legal'],
  ['(a)(8)', 'Motivated by a desire to provide necessities for family or self'],
  ['(a)(9)', 'Suffered repeated or continuous abuse by the victim, who was a spouse, intimate cohabitant or co-parent'],
  ['(a)(10)', 'If a firearm was used, it was unloaded or inoperable'],
  ['(b)(1)', 'No prior record, or an insignificant one given how recent and frequent the crimes were'],
  ['(b)(2)', 'Mental or physical condition that significantly reduced culpability'],
  ['(b)(3)', 'Psychological, physical or childhood trauma that was a factor in the crime'],
  ['(b)(4)', 'Offense connected to prior victimization, childhood trauma or mental illness (PC 1385(c))'],
  ['(b)(5)', 'Victim of intimate partner violence or human trafficking at the time, and it was a factor'],
  ['(b)(6)', 'Under 26 now or at the time of the offense'],
  ['(b)(7)', 'Juvenile when the current offense was committed'],
  ['(b)(8)', 'Voluntarily acknowledged wrongdoing before arrest or early in the process'],
  ['(b)(9)', 'Ineligible for probation, but would otherwise have been granted it'],
  ['(b)(10)', 'An enhancement could result in a sentence over 20 years'],
  ['(b)(11)', 'Multiple enhancements alleged in a single case'],
  ['(b)(12)', 'An enhancement could result in a discriminatory racial impact'],
  ['(b)(13)', 'An enhancement is based on a prior conviction over five years old'],
  ['(b)(14)', 'Made restitution to the victim'],
  ['(b)(15)', 'Satisfactory prior performance on probation, mandatory supervision, PRCS or parole'],
  ['(c)', 'Other factor declared by statute, or reasonably related to the defendant or the crime'],
]);

/** Must have been a contributing factor in the offense. */
export const LOW_TERM = list('PC 1170(b)(6)', [
  ['(A)', 'Psychological, physical or childhood trauma, including abuse, neglect, exploitation or sexual violence'],
  ['(B)', 'Youth: under 26 at the time of the offense (PC 1016.7(b))'],
  ['(C)', 'Victim of intimate partner violence or human trafficking before or at the time of the offense'],
]);

export const MIT_1385C = list('PC 1385(c)(2)', [
  ['(A)', 'Discriminatory racial impact (PC 745(a)(4))'],
  ['(B)', 'Multiple enhancements alleged in a single case'],
  ['(C)', 'The enhancement could result in a sentence over 20 years'],
  ['(D)', 'Offense connected to mental illness'],
  ['(E)', 'Offense connected to prior victimization or childhood trauma'],
  ['(F)', 'Current offense is not a violent felony (PC 667.5(c))'],
  ['(G)', 'Juvenile at the time of the current offense, or of a prior that triggers the enhancement'],
  ['(H)', 'The enhancement is based on a prior conviction over five years old'],
  ['(I)', 'The firearm used was inoperable or unloaded'],
]);
