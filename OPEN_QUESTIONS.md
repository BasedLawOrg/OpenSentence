# Open questions for the attorney

Until a question is answered, the app shows a warning where it matters. Answers are recorded under each question and take effect in Phase 1.

## A. Needed before Phase 1 (the engine)

1. **Attempted assault (golden test 3).** The test sentences 664/245(a)(1) to 18 months. CALCRIM 875's bench notes say there is no crime of "attempted assault" in California (*In re James M.* (1973) 9 Cal.3d 517, 519, 521–522). Keep the arithmetic for negotiated pleas and show a warning?
   - **Answered 2026-12-23:** Compute and warn. Keep the math and show a warning citing *James M.* Golden test 3 stays as written.
2. **State prison under PC 12022(c).** PC 12022(c)(2) sends the defendant to state prison despite PC 1170(h), the same way HS 11370.4(e) does. Plan §5.8 lists only 186.11 and 11370.4. Add it?
   - **Answered 2026-12-23:** Yes. A 12022(c) finding sends the whole sentence to state prison; cite PC 12022(c)(2).
3. **Juvenile strikes and PC 1170(h).** §5.8 bars county jail for any prior marked serious or violent. PC 1170(h)(3) speaks of a prior "conviction". Does a juvenile adjudication that counts as a strike also bar county jail?
   - **Answered 2026-12-23:** Yes. A juvenile strike bars county jail like an adult prior, as §5.8 is written.
4. **Gang findings.**
   - PC 1192.7(c)(28) makes a felony that "would also constitute a felony violation of Section 186.22" serious. Should a 186.22(b)(1) finding make the count serious? (See *People v. Briceno* (2004) 34 Cal.4th 451.)
     - **Answered 2026-12-23: follow *Briceno*.** This replaces the earlier answer below, which depended on *Briceno* and was given when the case had been misdescribed. *Briceno* (read on CourtListener) says (c)(28) "comes into play only if the defendant reoffends" (34 Cal.4th at p. 465), so a gang finding does not make the count serious in the current case. The engine follows *Briceno*: no 667(a), third strike or state prison from the finding alone, and a flag that the conviction is a strike in any later case.
     - **Superseded answer, 2026-12-23:** Yes, without bootstrapping. A (b)(1) finding makes the count serious but cannot by itself trigger the 5-year (b)(1)(B) term.
   - PC 667.5(c)(19) and (20) make gang-related extortion and PC 136.1 threats violent. Should a gang finding on those counts do that automatically?
     - **Answered 2026-12-23:** Not automatically. Show a "qualifying fact proved" checkbox and a warning; the count stays nonviolent until it is ticked.
   - PC 186.22(b)(4)(A) sets the minimum at the greater of 15/7 years or the determinate term with its enhancements. The plan gives only 15 or 7. Use the greater?
     - **Answered 2026-12-23:** Yes, use the greater. Show both figures in the audit trail.
5. **PC 12022.53(e)(1), vicarious gun use.** PC 667.5(c)(22) and 1192.7(c)(40) cover "any violation of Section 12022.53". Is the count of a defendant who didn't personally use the gun violent and serious?
   - **Answered 2026-12-23:** Yes, both, with a note that the finding is vicarious. No case law was researched.
6. **PC 12022.3(a).** It covers firearms and deadly weapons, but PC 667.5(c)(8) reaches only firearm use. Add a "firearm" checkbox that makes the count violent?
   - **Answered 2026-12-23:** Yes. Ticked: violent and serious. Unticked: serious only.
7. **Status or conduct?** The catalog treats PC 667.51(a) and PC 12022.1 as status enhancements (added once, full length). Correct?
   - **Answered 2026-12-23:** Correct. Both are status enhancements.
8. **PC 12022.95.** Treated as neither serious nor violent, and outside the GBI stacking group. Correct?
   - **Answered 2026-12-23:** Not violent, and outside the GBI stacking group. Add a "personally inflicted GBI" checkbox that makes the count serious under PC 1192.7(c)(8).
9. **PC 667.61.** The plan lists 15 and 25 to life. PC 667.61(j)(1) and (l) also set life without parole for minor victims, so that tier was added. OK?
   - **Answered 2026-12-23:** Yes, keep the life-without-parole tier.
10. **17(b) when there is no misdemeanor row.** 128 felony wobbler rows have no misdemeanor row with the same section, and 13 have several possible ones. What should the 17(b) switch do for them?
   - **Answered 2026-12-23:** No misdemeanor row: use 364 days (PC 18.5) with a warning to check the statute. Several rows: the attorney picks one.
11. **Overlapping custody periods.** The plan says merge them. Open P.C. warns but counts both, so the two tools would differ. Which one, for both tools?
   - **Answered 2026-12-23:** Merge in both. OpenSentence merges and shows a notice; Open P.C. gets an upstream item (section C).
12. **Four-day minimum for PC 4019 credit.** Open P.C.'s formula has no 4-day minimum (former 4019(e)). Add it to both tools?
   - **Answered 2026-12-23:** Leave it out of both. The current PC 4019(e) and *People v. Dieck* (2009) 46 Cal.4th 934 were raised from memory and have not been verified. "Former" above may be wrong. *Update:* *Dieck* was read later that day; it confirms the minimum goes by the total commitment, not presentence days.
13. **Stacking warnings.** §5.7 says "warnings, not silent fixes", but golden test 14 expects a *blocking* warning for 12022.53(d) plus 12022.7. Should the app refuse the combination, or warn and still compute?
   - **Answered 2026-12-23:** Warn and still compute a total with both terms. Golden test 14 was reworded to match, with the attorney's approval on 2026-12-23.

## A2. Raised while building the engine (Phase 1)

All answered 2026-12-23 and in the engine.

1. **Third strike, option (iii).** Enhancements inside the minimum are also added as a determinate term. *People v. Dotson* (1997) 16 Cal.4th 547, 559–560 says so for PC 667(a); conduct enhancements are treated the same way.
2. **Gang life term, PC 186.22(b)(4).** Enhancements count only inside the determinate alternative. A strike doubles the 15/7 years and the base term, not enhancements. No case found, so both points show a warning.
3. **Enhancements on a life count** are added in full. *People v. Felix* (2000) 22 Cal.4th 651, 656.
4. **Gang finding on a felony that itself carries life.** No added term; a 15-year minimum applies if the count's own minimum is shorter. *People v. Lopez* (2005) 34 Cal.4th 1002; *People v. Montes* (2003) 31 Cal.4th 350. A strike doubles the 15 years: *People v. Jefferson* (1999) 21 Cal.4th 86, 101–102. *Jefferson* was found after the question was asked. A third strike is unsettled and shows a warning.
5. **PC 667(a) and 667.5 on the same prior.** Only PC 667(a) is imposed. *People v. Jones* (1993) 5 Cal.4th 1142, 1150. *Jones* itself struck a 667.5(b) term; 667.5(a) is treated the same way.
6. **Stayed enhancement findings** make a count serious or violent, with a warning when that is the only reason. This departs from §5.3.
7. **Concurrent counts.** The total is the longer of the consecutive total and the longest concurrent count, with a warning.
8. **Principal-term ties** go to the lower total, with a note giving the other figure.
9. **Super-strike prior dismissed under Romero** still brings third-strike sentencing if two other strikes remain, with a warning. No case found.
10. **Attempted misdemeanors** are half the jail maximum under PC 664(b), as the attorney confirmed.

**Citations.** Read on 2026-12-23: *Briceno* (CourtListener, in part); *Dotson*, *Lopez*, *Montes*, *Jones*, *Felix*, *Vargas*, *Jefferson*, *Dieck*, and *Garcia* (1999) 20 Cal.4th 490 (scocal.stanford.edu). *In re Varnell*'s cite was confirmed but the case was not read. Still to verify, because the statute sites blocked automated access: the current text of PC 664, 190, 669, 1168(b), 19.2 and 4019(e). The other cases cited come from the plan.

## A3. Raised by the section aliases (2026-12-23)

1. **Attempted second-degree robbery** is 16 months, 2 or 3 years, not half. PC 213(b); PC 18(a); *People v. Moody* (2002) 96 Cal.App.4th 987. This departs from plan §5.1. *Moody* was confirmed from search excerpts, not read in full.
   - **Answered 2026-12-23:** Follow *Moody*.
2. **PC 288a to 287.** The alias carries subdivisions across. PC 189(a) refers to "former Section 288a"; the 2018 renumbering bill itself couldn't be opened. Before 2019 some subdivisions may have differed.
3. **Old weapons sections** follow the Law Revision Commission's disposition table (clrc.ca.gov/M300.html). Rows give today's terms, not those in force on an old offense date.

## A4. Raised by custody credits and release dates (2026-12-23)

1. **CDCR rates are checked.** Every rate in plan §5.11 matches 15 CCR § 3043.2 as read on law.cornell.edu on 2026-12-23 (last changed 2024-07-01). That page gives no "current through" date. The group names A1, A2, B, D1, M and F come from the plan; the regulation speaks of minimum custody, fire camp and Work Group F.
2. **Pending Supreme Court case.** *Criminal Justice Legal Foundation v. CDCR* (Cal. Ct. App., July 28, 2025, C100274) limits using these credits to advance parole eligibility on indeterminate terms. The Supreme Court granted review limited to that point. The app gives no date for a life term, so nothing changes now. This comes from search excerpts; neither the opinion nor the docket was read.
3. **Custody that is still open.** The plan (§5.10) and Open P.C. count it through today. Should it count through the sentencing date?
   - **Answered 2026-12-23:** Yes. Open custody counts through the sentencing date once one is entered, and through today otherwise. Open P.C. still stops at today, so the two tools can differ.
4. **Certified record of a prior.** Ticking CRC 4.421(c), "other factor", used to unlock the upper term on a certified record. That now takes its own entry, "the bare fact of a prior conviction". A case saved with the old tick shows the lock again until the new entry is ticked.
5. **Credit after sentencing in county jail** uses the same rate as before sentencing, as §5.11 says, including a rate set by hand or the rate for custody before October 2011.

## B. Fields the plan's data model needs (added in Phase 1)

- A per-count "mandatory consecutive" checkbox (§5.4 calls for one; §4 has no field).
- A per-count offense date (needed to suggest the youth factor in §5.2).
- A per-count "peace officer, firefighter or custodial victim" flag for 664(e)/(f) attempted murder (§5.1).
- A proof basis for each aggravating factor (§1 and golden test 13; §4 stores only factor names).
- The mandatory-supervision portion of a split sentence (§5.8).
- Added while building: an attorney-entered term, the misdemeanor row for 17(b), misdemeanor days below the maximum, the `ifProved` checkbox on an enhancement, and a PC 186.11 finding (no Open P.C. row).

## C. For Open P.C. (fix upstream in `corrections.json`)

1. **`pc-5779`, PC 451.1(a)** is an arson enhancement of 3, 4 or 5 years, but it is listed as a felony with no term. It should probably be an enhancement row.
2. **`pc-185`, PC 4500** reads "DEATH OR LIFE". If the victim doesn't die within a year and a day, the statute says life without the possibility of parole for nine years. The row has no such option.
3. **Enhancements with no row:** PC 186.11 (which §5.8 depends on), 12022(b)(2), 12022(d), 667.51(c). No statute text for 186.11 either.
4. **41 felony rows end in "OR J" but aren't marked as wobblers.** Is that intended? Ids: fg-10, pc-57, pc-186, pr-312, pc-403, pc-477, wi-553, wi-556, ec-628, ec-629, ec-630, wi-639, pc-674, cc-692, cc-702, cc-703, pc-812, pc-815, pc-934, pc-948, pc-1110, pc-1255, bp-1306, bp-1358, fa-1391, bp-1403, hs-1575, pc-1829, hs-1982, hs-1986, pc-2522, pc-2661, hs-2837, pc-3067, hs-3533, pc-3699, pc-3700, el-3840, el-3841, el-3842, el-3866.
5. **Overlapping custody periods** are counted twice in the custody tab, with a warning. The attorney wants them merged (question 11).
6. **Wobblers without a clear misdemeanor row:** 128 felony wobbler rows have no misdemeanor row with the same section, and 13 have several (question 10).

7. **Sections cited in charging papers with no row.** OpenSentence finds these through `src/data/aliases.ts`; Open P.C. could do the same: PC 212.5, 213(a)(1)(B), 213(a)(2), 189, 190, 193, 193.5, 204, 206.1, 208(a), 262, 264(a), 461, 473(a), 486, 488, 489, 490, 490.2, 514, 519, 520; VC 23103.5, 23536, 23550, 23550.5, 23554, 23560; and the weapons sections from before 2012.
8. **Terms with no row at all.** The app explains these and adds nothing: PC 191.5(d) (15 to life), PC 208(b) (5, 8 or 11), PC 264(c) (9, 11 or 13; or 7, 9 or 11), VC 20001(b)(2) (2, 3 or 4), VC 23566 (2, 3 or 4), VC 23540 and 23546 (up to 1 year). VC 23153(e) has no row either; search offers the other 23153 rows as the closest match.
9. **Punishment sections with no statute text:** PC 17, 18, 19, 190, 193, 193.5, 204, 208, 264, 490, 520 and 664. When a report needs one of these, it says Open P.C. has no text for it.

## Resolved

- **PC 667.10(a)** (plan §2.4): fixed upstream on 2026-12-23 (commit e5176fb). The row now reads +2 years, and PC 667.51(a) (+5 years) has its own row. The catalog has 42 entries as a result.
