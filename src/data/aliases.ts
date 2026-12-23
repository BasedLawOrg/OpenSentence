// Sections that charging papers cite but Open P.C. files under another section: degrees, punishments, and old numbers.
// Checked 2026-12-23 against the statutes (california.public.law) and, for weapons, the Law Revision Commission's
// disposition table. An alias only finds a row. It never changes a term, so a section whose term differs from every row goes in NO_ROW.

export interface Alias {
  code: string;
  /** As cited, without parentheses: "212.5c". */
  from: string;
  /** Row ids, or a section in the same form as `from`, meaning all its rows. */
  to: string[];
  note: string;
  attempt?: true;
}
const a = (code: string, from: string, to: string, note: string): Alias => ({ code, from, to: to.split(' '), note });
const old = (from: string, to: string): Alias => a('PC', from, to, 'renumbered in 2012');

export const ALIASES: Alias[] = [
  // Robbery
  a('PC', '212.5a', 'pc-85 pc-88', 'first-degree robbery'),
  a('PC', '212.5b', 'pc-85', 'first-degree robbery (ATM)'),
  a('PC', '212.5c', 'pc-86', 'second-degree robbery'),
  a('PC', '213a1b', 'pc-85', 'punishment for first-degree robbery'),
  a('PC', '213a2', 'pc-86', 'punishment for second-degree robbery'),
  { ...a('PC', '213b', 'pc-86', 'attempted second-degree robbery'), attempt: true },
  // Homicide
  a('PC', '189a', 'pc-15', 'first-degree murder'), a('PC', '189b', 'pc-16', 'second-degree murder'),
  a('PC', '190a', 'pc-15 pc-16', 'punishment for murder'), a('PC', '190b', 'pc-4352', 'second-degree murder of a peace officer'),
  a('PC', '190.2', 'pc-15', 'special circumstances; pick life without parole or death as the murder term'),
  a('PC', '191.5c1', '191.5a', 'punishment for 191.5(a)'), a('PC', '191.5c2', '191.5b', 'punishment for 191.5(b)'),
  a('PC', '193a', '192a', 'punishment for voluntary manslaughter'), a('PC', '193b', '192b', 'punishment for involuntary manslaughter'),
  a('PC', '193c', '192c', 'punishment for vehicular manslaughter'), a('PC', '193.5', '192.5', 'punishment for vessel manslaughter'),
  // Other crimes against the person
  a('PC', '204', '203', 'punishment for mayhem'), a('PC', '206.1', '206', 'punishment for torture'),
  a('PC', '208a', '207a 207c 207d', 'punishment for kidnapping'),
  a('PC', '262', '261', 'spousal rape, now charged under 261'), a('PC', '264a', '261', 'punishment for rape'),
  a('PC', '288a', '287', 'oral copulation, now 287'),
  a('PC', '519', '518', 'defines fear for extortion'), a('PC', '520', '518', 'punishment for extortion'),
  // Property
  a('PC', '461a', '460a', 'punishment for first-degree burglary'), a('PC', '461b', '460b', 'punishment for second-degree burglary'),
  a('PC', '473a', '470 475 476', 'punishment for forgery'),
  a('PC', '486', 'pc-300 487', 'degrees of theft'), a('PC', '488', 'pc-300', 'petty theft'), a('PC', '490', 'pc-300', 'punishment for petty theft'), a('PC', '490.2', 'pc-300', 'theft of $950 or less'),
  a('PC', '489a', '487d2', 'punishment for grand theft of a firearm'), a('PC', '489b', '487a', 'punishment for grand theft of livestock'), a('PC', '489c', '487', 'punishment for grand theft'),
  a('PC', '514', '503 504 508', 'punishment for embezzlement'),
  // Weapons, before 2012
  old('12020a1', '21810 22210 22410 24310 24410 24510 24610 24710 20310 20910 33215'), old('12020a4', '21310'),
  old('12021a', '29800a'), old('12021c', '29805'), old('12021d', '29815'), old('12021e', '29820'), old('12021g', '29825'), old('12021.1', '29900'),
  old('12025a', '25400a'), old('12025b', '25400'), old('12031', '25850'), old('12034', '26100'), old('12072', '27500 27510'), old('12090', '23900'), old('12094', '23920'),
  old('12101a', '29610'), old('12101b', '29650'), old('12220', '32625'), old('12280a', '30600'), old('12280b', '30605'),
  old('12303.2', '18715'), old('12303.3', '18740'), old('12308', '18745'), old('12309', '18750'), old('12310', '18755'), old('12312', '18720'),
  old('12316b1', '30305a'), old('12316b4', '30305b'), old('12320', '30315'), old('12403.7', '22810'), old('653k', '21510'),
  // DUI
  a('VC', '23536', 'vc-2419 vc-2412 vc-2409 vc-2414 vc-2430 vc-2424 vc-2425', 'punishment for a first DUI'),
  a('VC', '23550', 'vc-2418 vc-2417 vc-4229', 'DUI with three or more priors'),
  a('VC', '23550.5', 'vc-2418 vc-2417 vc-4229', 'DUI with a prior felony DUI'),
  a('VC', '23554', '23153', 'punishment for a first DUI with injury'), a('VC', '23560', '23153', 'DUI with injury and one prior'),
  a('VC', '23103.5', '23103', 'wet reckless'),
];

/** Citations with no row that can stand in for them, and what to tell the user instead. */
export const NO_ROW: { code: string; from: string; text: string }[] = [
  { code: 'PC', from: '191.5d', text: 'PC 191.5(d) is 15 years to life. Open P.C. has no row for it, and 191.5(a) carries a different term.' },
  { code: 'PC', from: '208b', text: 'PC 208(b), kidnapping a child under 14, is 5, 8 or 11 years. Open P.C. has no row for it, and PC 207(a) carries a shorter term.' },
  { code: 'PC', from: '264c', text: 'PC 264(c), forcible rape of a minor, is 9, 11 or 13 years (under 14) or 7, 9 or 11 (14 or older). Open P.C. has no row for it, and PC 261(a)(2) carries a shorter term.' },
  { code: 'VC', from: '20001b2', text: 'VC 20001(b)(2), death or permanent serious injury, is 2, 3 or 4 years. Open P.C. has no row for it, and VC 20001(a) carries a shorter term.' },
  { code: 'VC', from: '23566', text: 'VC 23566, DUI with injury and two or more priors, is 2, 3 or 4 years. Open P.C. has no row for it, and VC 23153 carries a shorter term.' },
  { code: 'VC', from: '23540', text: 'VC 23540, a second DUI, is 90 days to 1 year. Open P.C. has no row for it, and VC 23152 has a lower maximum.' },
  { code: 'VC', from: '23546', text: 'VC 23546, a third DUI, is 120 days to 1 year. Open P.C. has no row for it, and VC 23152 has a lower maximum.' },
  { code: 'PC', from: '1170.12', text: 'That is a strike allegation. Use Prior strikes, next to this box.' },
  ...['667b', '667c', '667d', '667e'].map(from => ({ code: 'PC', from, text: 'That is a strike allegation. Use Prior strikes, next to this box.' })),
  { code: 'PC', from: '664', text: 'PC 664 is attempt. Type it with the crime, like 664/211.' },
];
