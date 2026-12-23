# OpenSentence — Build Plan

**What this is:** a California felony sentencing calculator and "what-if" scenario builder that replaces CrimeTime. It's an attorney tool. It runs entirely in the browser, sends nothing anywhere, and takes all of its charge data from Open P.C.

**How to use this file:** build it phase by phase, and stop at each checkpoint.

---

## 0. Ground rules

1. **Work in phases (§9).** Finish a phase, run `npm test` and `npm run build`, commit, then stop at a ✅ checkpoint and summarize what to check. Don't start the next phase until the attorney says go.
2. **Open P.C. is the source of truth for charge data.** Use its punishment strings and its serious, violent, strike, wobbler, 1170(h), super-strike and PC 290 flags exactly as they are. Don't re-derive or "correct" them in this repo. If a row looks wrong, add it to `OPEN_QUESTIONS.md` (the attorney fixes it upstream in OpenPC's `corrections.json`).
3. **Don't invent law.** Every rule the engine applies is listed in §5. If a situation isn't covered there, don't guess: show a plain warning in the UI and add the question to `OPEN_QUESTIONS.md`.
4. **Every number the engine shows needs a reason.** Engine functions return the result plus an audit trail of steps, each with a statute or case citation. The UI can show it on demand ("Why?").
5. **No client data in the repo.** All test fixtures use made-up names and case numbers ("Jane Doe", "SYNTH-001"). Add a pre-commit hook that rejects commits matching a gitignored `.pii-blocklist`.
6. **Keep it lean.** Few dependencies, no backend, no analytics, no accounts. Speed matters more than polish. CrimeTime parity is the bar.

---

## 1. Scope

### v1: CrimeTime parity (build all of this)

| Area | What it does |
|---|---|
| **Case list** | Search by last name or case number; add, edit, delete; status Open/Closed; sortable columns. |
| **Scenarios** | Several per case (e.g., "Original Case", "Plea Offer A", "Trial Exposure"); clone a scenario; switch instantly. |
| **Charges matrix** | Add charges by typing a section ("245a1", "211", "664/187"); the global Prior Strikes control and a priors drawer; Low / Middle / Upper buttons; an auto-elected Principal badge; CS / CC / 654-stayed / full-term CS; enhancements nested under each count; status enhancements (priors); a live sentence for each row. |
| **Tools & Settings** | Per-scenario switches: Romero by count, 17(b) reduction, SB 1393, attempt mode, 654 groups, Prop 36 (2012) exceptions. |
| **Aggravation & Mitigation** | CRC 4.421 / 4.423 checklist; 1170(b)(6) low-term factors; 1385(c) mitigating circumstances. Each aggravating factor records how it was proved. |
| **Custody credits** | Custody periods by date or by day count; statutory presentence credits. |
| **Release date** | Determinate term → days → release-date estimate (see §5.11 for what's estimated and how it's labeled). |
| **Probation & consequences flags** | Hints derived from the data: strike created, PC 290, state prison vs. 1170(h), Prop 57, credit limits, and presumptive probation bars triggered by enhancements (advisory only). |
| **Elements & jury instructions** | Each count and enhancement suggests its CALCRIM instructions automatically (§2.5); the attorney adds or removes them. The Elements view shows the numbered elements; the Jury Instructions section shows the full text, bench notes and authority. Aggravating factors link to CALCRIM 3224–3238. |
| **Reports** | A "Create Reports" dialog with section checkboxes and a scenario picker; a clean black-and-white print layout (§7). |
| **Backup** | JSON export/import of all cases, with optional passphrase encryption. |

### Not in v1 (needs data this project doesn't have yet)

- **Immigration consequences.**
- **A full probation-eligibility rules engine.** v1 only shows the hints described above.

---

## 2. Source data: Open P.C.

### 2.1 How to get it

- Add OpenPC as a git submodule at `vendor/OpenPC` (`https://github.com/BasedLawOrg/OpenPC`), pinned to a commit.
- Write `scripts/sync-openpc.mjs` (`npm run sync-data`). It reads `vendor/OpenPC/OpenPC.html`, takes the text between `/* OPC:DATA:BEGIN */` and `/* OPC:DATA:END */`, strips the leading `window.OPC_DATA =` and trailing `;`, and parses the JSON. That gives the **built** data, with all of Open P.C.'s 1,316 corrections already applied. **Don't** read `openpc-pipeline/data/offenses.json`: it's the raw DOJ base, before corrections.
- Write `src/data/generated/openpc.json` (`offenses` + `meta`) and `src/data/generated/texts.json` (statute text). Load the texts lazily in the hosted build.
- The script prints counts and fails if the shape changes. At the time of writing, there are **5,779 offenses** (1,357 F, 3,036 M, 1,345 I, 41 E) and **2,904 statute texts**.

### 2.2 Record shape (from the current build)

```jsonc
{
  "id": "pc-82",            // stable id
  "code": "PC",             // PC, VC, HS, BP, WI, FA, ...
  "section": "211",
  "base": "211",
  "severity": "F",          // F felony, M misdemeanor, I infraction, E enhancement (hand-made rows)
  "wobbler": false,
  "desc": "ROBBERY",
  "sentence": "2,3,5 YRS (2ND DEG) OR 3,4,6 YRS (1ST DEG)",
  "expMax": {"y":6,"m":0,"d":0},   // may be null
  "pc1170h": false,
  "strike": "Y", "serious": "Y", "violent": "Y",  // "Y" | "N" | "C" (conditional)
  "superStrike": "Y", "sexReg": "N",               // "Y" | "N" | "C"
  "notes": { "serious": "...", "violent": "...", "general": "..." },  // the reason behind each flag; show it
  "cats": ["Robbery"],
  "hasText": true
}
```

- A **wobbler** usually appears as **two rows** (an F row and an M row) with the same code and section. The 17(b) toggle switches a count from the F row to its M row.
- **"C" (conditional)** means the flag applies only if an extra fact is charged and proved; `notes` explains which fact. In the engine, "C" counts as **No** until the attorney ticks "qualifying fact proved" on that count. The checkbox shows the note text next to it.
- **Statute text** is keyed like `"PEN|211"`, `"VEH|23152"`, `"HSC|11352"`. Build the code-to-prefix map from the keys that actually appear in `texts.json`.

### 2.3 Parsing punishment strings → `src/data/punishment.ts`

Write a parser that turns each `sentence` string into a structured `Punishment`, and a test that runs it over **every** F, M and E row. The test fails on any row that neither parses nor appears in `src/data/unparsed-allowlist.ts`. Felony strings currently seen include:

| Pattern (examples) | Parsed as |
|---|---|
| `16 MO,2,3 YRS` · `2,3,4 YRS` · `16,20,24 MO` · `8,12,18 MO` · `3,6,11 YRS` | a triad in months |
| …same with ` OR J` | a triad, plus a jail alternative (it's a wobbler) |
| …same with ` OR F` | a triad, plus a fine alternative |
| `LIFE` · `15 YRS TO LIFE` · `25 YRS TO LIFE` · `LIFE W/O PAROLE` · `DEATH OR LIFE` | indeterminate (min years / LWOP / death) |
| `2,3,5 YRS (2ND DEG) OR 3,4,6 YRS (1ST DEG)` · `5,8,12 YRS OR 15 YRS TO LIFE` · `LIFE W/O PAROLE OR LIFE` | **options**: the user picks one on the count (e.g., a degree selector) |
| `1 YR 1 DA` · `1 YR 1 DA OR J` · `5 YRS OR F` · `2-5 YRS` · `NOT EXC 1 YR OR J` · `180-365 DA JAIL OR F` | fixed term or range: show as-is, let the attorney enter the term |
| `""` · `N/A` | no punishment: allowlist with a reason |

Misdemeanor strings look like `1-180 DA JAIL`, `1-365 DA JAIL OR F`, `30-180 DA JAIL`, `FINE`. Take the max days. **If the max is 365, use 364 (PC 18.5(a))** and note that in the audit trail.

For **murder** (`PC 187`), don't rely on the string. Give the count a selector: 15-to-life (2nd degree, PC 190(a)); 20-to-life (2nd degree from a vehicle, PC 190(d)); 25-to-life (1st degree, PC 190(a), or 2nd degree peace officer, PC 190(b)); LWOP (PC 190.2 special circumstance, or PC 190(c)); Death (PC 190.2).

### 2.4 Enhancement catalog → `src/data/enhancements.ts` (hand-written)

Open P.C. has 41 enhancement rows (`severity: "E"`). Their strings vary (`+3, 4, OR 10 YRS`, `+5 YRS PER PRIOR`, `+3, 5, 10, 15, 20, OR 25 YRS`, `PER (b)/(c)/(d)`, `BASE TERM x 2`), so **don't parse them**. Write a typed catalog with one entry per E row, keyed by the Open P.C. id, using the row's `notes.general` and the statute text in `texts.json` as the source. Each entry has a `kind`:

- `triad`: e.g., 12022.5(a) 3/4/10; 12022.7(d) 4/5/6; 186.22(b)(1)(A) 2/3/4.
- `fixed`: e.g., 12022(b)(1) 1 yr; 12022.7(a) 3 yrs; 12022.53(b) 10; (c) 20.
- `fixedIndeterminate`: 12022.53(d), 25-to-life.
- `tiers`: the user picks a tier, e.g., the HS 11370.4(a)/(b)/(c) weight tiers. **This is not a triad**, so SB 567 doesn't apply.
- `perVictim`: VC 23558, +1 each, max 3.
- `perPrior`: 667(a)(1) 5 yrs; 667.5(a) 3 yrs; 667.5(b) 1 yr, sexually violent priors only (SB 136).
- `alternativeScheme`: **replaces** the base term instead of adding to it. Covers 667.61 One Strike (15- or 25-to-life), 186.22(b)(4) gang life term (7 or 15 min), and 667(e)(1)/(e)(2), which the strikes engine handles (§5.4) rather than the catalog.

Each entry also records:
- **Type:** conduct or status.
- **Stacking category:** weapon or GBI (§5.7).
- **Classification effects:** whether the enhancement makes the offense violent (667.5(c)(8): firearm use under 12022.5/12022.53/12022.55, or GBI under 12022.7/12022.8/12022.9) or serious (1192.7(c)(8), (23)).
- **Required base offense, if any:** e.g., 11370.4 only on 11351/11352/11378/11379; 23558 only on 23153/191.5/192.5(a); 12022.8 only on the listed sex offenses.

Each entry also lists its **CALCRIM instructions** (`calcrim: string[]`), taken from the instruction titles (§2.5). For example: 12022(b) → 3145; 12022.5 → 3146 (3147 for an assault weapon or machine gun); 12022.53(b)/(c)/(d) → 3148/3149/3150; 12022.7(a)/(b)/(c)/(e) → 3160/3161/3162/3163; 11370.4 → 3200; 186.11 → 3221; 667.9 → 3222. Check each against the parsed titles; don't trust this list blindly.

**Before writing the catalog, flag these in `OPEN_QUESTIONS.md` for the attorney:**
- `pc-enh-667_10_a` reads "+5 YRS / PRIOR 288". Open P.C.'s own text for PEN|667.10 says it's a **2-year** enhancement for a PC 289 offense against a vulnerable victim, with a prior 289. The +5 years for PC 288 with a prior is **PC 667.51(a)**, which has no row. Wait for the upstream fix; until then, mark the entry "needs review" and show a warning when it's used.

### 2.5 CALCRIM: elements and jury instructions

**Source.** The attorney has the official *Judicial Council of California Criminal Jury Instructions*, **2026 edition** (LexisNexis Matthew Bender, official publisher), as one PDF: `CALCRIM_FULL_2026.pdf`, 2,366 pages, with instructions revised through **February 2026**. The Judicial Council also published an **October 2026 supplement** (`calcrim_2026_supplement.pdf` on courts.ca.gov). Ingest both. A supplement instruction replaces the same-numbered instruction from the edition, and each instruction records which source it came from.

**Licensing: what may go in the repo.**
- Under CRC rule 2.1050, the Judicial Council intends the instructions to be freely available for use and reproduction, and the publisher claims no copyright in the instruction text, bench notes, authority, or committee commentary. Keep those parts.
- **Drop every "SECONDARY SOURCES" section.** Those are the publisher's own references to its treatises (lines ending "(Matthew Bender)").
- Don't copy the publisher's front matter.
- **Don't commit the PDFs.** Put them in a gitignored `vendor/calcrim/` folder and record each file's SHA-256 and source in the output's `meta`.
- Credit the instructions in the app and in printed reports as "Judicial Council of California Criminal Jury Instructions (2026 ed., Oct. 2026 supp.), CALCRIM No. ___".

**Ingest script: `scripts/ingest-calcrim.py`** (`npm run ingest-calcrim`). Use Python with the standard library and `pdftotext -layout` from poppler (`brew install poppler`). Extraction takes about 2 minutes for the full volume. Output goes to `src/data/generated/calcrim.json`, which **is** committed, so the app build never needs the PDF. What I found when I inspected the text output:

- **Finding instructions:** a header looks like `NNN. Title (Pen. Code, § X)`, possibly indented. The same line first appears in each series' table of contents, so **use the last occurrence of each number** as the start of the instruction. Titles often wrap, and the statute citation can be on the next line, so keep joining lines until the parentheses balance. Skip "Reserved for Future Use" entries. A quick pass found about **781** real instructions. Check that count against the table-of-contents lists.
- **Page clutter to remove:** running heads (`CALCRIM No. 1600      ROBBERY AND CARJACKING`, and the mirrored version), page numbers on lines by themselves, and series banners.
- **Parts of an instruction, in order:**
  1. The instruction text.
  2. A history line (`New January 2006; Revised …`).
  3. `BENCH NOTES`.
  4. `AUTHORITY`.
  5. `SECONDARY SOURCES` (drop).
  6. `RELATED ISSUES` / `COMMENTARY` (keep).

  Store each part separately. Keep the instruction's own bracket and parenthesis options (`[in Count ___]`, `(he/she)`, `<insert …>`) verbatim; don't resolve them.
- **Elements:** the numbered list after "must prove that:" (543 instructions have one). Items are `1.`, `2.` …, with continuation lines indented, and `AND`/`OR` connector lines between them. Store them as an array of `{ n, text, connector }`.
- **Statute mapping:** take every (code, section) from (a) the title citation and (b) the `AUTHORITY` bullets that start "Elements." (about 410 instructions have one). Normalize the code names: Pen. Code → PC, Veh. Code → VC, Health & Saf. Code → HS, Bus. & Prof. Code → BP, Welf. & Inst. Code → WI, and so on.
- **Matching to Open P.C. rows:** match on exact code + section first, then code + base section. A rough first pass matched about 515 of the 1,357 felony rows, including all the common charges. For example: 211 → 1600; 245(a)(1) → 875; 459 → 1700; 187 → 520; 273.5(a) → 840; VC 10851 → 1820; VC 23152 → 2110; 422 → 1300; 496(a) → 1750; 261(a)(2) → 1000; HS 11352 → 2300/2301. Many uncommon statutes simply have no CALCRIM instruction. That's fine; those counts can search all instructions instead.
- **Watch for noise:** authority lines also cite definitional sections (for example, "Pen. Code, § 3" or "§ 240" inside 875's authority line). Keep only sections that match an offense row or an enhancement, and rank the title citation first.

**Attorney overrides: `src/data/calcrimMap.ts`.** A hand-edited map that adds, removes, or reorders suggestions for an Open P.C. id. It wins over the automatic match. Seed it during Phase 0 with any obvious fixes.

**Automatic extras when building a count's list:**
- Attempt mode `half` adds **460** (Attempt Other Than Attempted Murder).
- Attempted murder adds **600**, plus **601** when premeditated.
- Conspiracy adds **415**.
- Each enhancement adds its catalog `calcrim` entries.
- A prior-conviction allegation adds **3100/3101** (prior conviction, nonbifurcated or bifurcated trial).

**Aggravating factors.** In `src/data/factors.ts`, link each CRC 4.421 factor to its CALCRIM instruction by title. For example: (a)(1) → 3224; (a)(2) → 3225; (a)(3) → 3226; (a)(4) → 3227; (a)(5) → 3228; (a)(6) → 3229; (a)(8) → 3230; (a)(9) → 3231; (a)(10) → 3232; (a)(11) → 3233; (b)(1) → 3234; (b)(2) → 3235; (b)(5) → 3238. Verify every link against the parsed title. This shows the attorney which instruction a jury would get on each factor, which ties into the SB 567 / *Wiley* proof tracking (§5.2).

**Tests:**
- The instruction count matches the table-of-contents lists.
- 1600 has exactly 6 elements.
- No instruction text contains "(Matthew Bender)".
- Every number listed in `calcrimMap.ts`, the enhancement catalog and `factors.ts` exists in the parsed data.

---

## 3. Stack and repo layout

- **Vite + React + TypeScript + Vitest.** Plain CSS (CSS variables, light and dark). No UI framework.
- **Storage:** IndexedDB through `idb-keyval` (or `dexie` if queries get complicated).
- **Offline single-file build:** `vite-plugin-singlefile` → `dist-single/OpenSentence.html`, the same distribution model as Open P.C. There's also a normal hosted build for Netlify.
- **Date math:** port Open P.C.'s `DateMath` and `courtHolidays()` (with `HOLIDAY_OVERRIDES` and `holidayYearNote`) from `OpenPC.html` into `src/engine/dates.ts`. Keep behavior identical, and add tests.

```
OpenSentence/
  BUILD_PLAN.md  OPEN_QUESTIONS.md  README.md  LICENSE (MIT)  LICENSE-DATA.md (CC BY 4.0, credit Open P.C.)
  vendor/OpenPC/                 git submodule (read-only)
  vendor/calcrim/                CALCRIM PDFs (gitignored; never committed)
  scripts/sync-openpc.mjs
  scripts/ingest-calcrim.py
  src/
    data/generated/              openpc.json, texts.json, calcrim.json (generated; never hand-edit)
    data/calcrimMap.ts           attorney overrides: Open P.C. id -> CALCRIM numbers
    data/punishment.ts           string -> Punishment parser
    data/enhancements.ts         hand-written catalog (§2.4)
    data/unparsed-allowlist.ts
    data/cdcrCredits.ts          dated CDCR good-conduct table (§5.11)
    data/factors.ts              CRC 4.421 / 4.423 / 1170(b)(6) / 1385(c) checklists
    engine/                      PURE TypeScript: no React, no DOM, no storage
      types.ts dates.ts terms.ts classify.ts strikes.ts calculate.ts credits.ts release.ts flags.ts
      __tests__/
    store/                       IndexedDB, export/import, encryption
    ui/                          React screens and components
    print/                       report layout and print CSS
```

---

## 4. Data model (`src/engine/types.ts`)

```ts
type Months = number;                       // whole months
interface Term { months: number; days: number }   // days only from 1/3 or 1/2 remainders (1 month = 30 days for those), or misdemeanors

type Punishment =
  | { kind: 'triad'; low: Months; mid: Months; up: Months; jailAlt?: boolean; fineAlt?: boolean }
  | { kind: 'indeterminate'; minYears: number }        // e.g. 15, 25; 7 for "life" (PC 3046)
  | { kind: 'lwop' } | { kind: 'death' }
  | { kind: 'options'; options: { label: string; p: Punishment }[] }
  | { kind: 'fixed'; term: Term }
  | { kind: 'misdemeanor'; maxDays: number }
  | { kind: 'manual'; raw: string };                   // attorney types the term

type TermChoice = 'low' | 'mid' | 'up';
type Mode = 'CS' | 'CC' | 'STAYED_654' | 'FULL_TERM_CS';
type AttemptMode = 'none' | 'half' | 'murder_unpremeditated' | 'murder_premeditated' | 'life_offense' | 'builtin';
type ProofBasis = 'none' | 'stipulated' | 'jury' | 'court_after_waiver' | 'certified_record_fact_of_conviction';

interface EnhancementOnCount {
  id: string; catalogId: string;
  choice?: TermChoice; tier?: number; victims?: number;
  status: 'imposed' | 'punishment_struck' | 'dismissed' | 'stayed';   // 1385(b)(1) strike-punishment vs dismiss
  stepDownTo?: string;                                                  // Tirado / McDavid (firearm only)
  aggravatorBasis?: ProofBasis;                                        // unlocks Upper (1170.1(d)(2))
}

interface Count {
  id: string; n: number;
  offenseId: string;                 // Open P.C. id (F or M row)
  optionIndex?: number;              // for 'options' punishments (degree, etc.)
  murderTerm?: '15L' | '20L' | '25L' | 'LWOP' | 'DEATH';
  attempt: AttemptMode;
  reduced17b: boolean;               // swaps to the M row of a wobbler
  conditionalProved: { serious?: boolean; violent?: boolean; sexReg?: boolean };  // for "C" flags
  choice: TermChoice;
  upperBasis: ProofBasis;            // SB 567 / Wiley
  lowTermFactors: boolean;           // 1170(b)(6) presumption applies
  mode: Mode;
  fullTermReason?: '667.6(c)' | '667.6(d)' | '1170.1(c)' | '1170.15';
  group654?: string;                 // AB 518: user picks the executed count
  status: 'convicted' | 'charged' | 'dismissed';
  prop36Exceptions: { drugQty?: boolean; sexOffense?: boolean; armedOrGbiIntent?: boolean }; // 1170.12(c)(2)(C)(i)-(iii)
  principalOverride?: boolean;       // warns when used
  enhancements: EnhancementOnCount[];
  calcrim: { added: string[]; removed: string[] };   // attorney edits on top of the auto-suggested list (§2.5)
  notes?: string;
}

interface Prior {
  id: string; section: string; date?: string;
  isStrike: boolean; isSeriousOrViolent: boolean; isSuperStrike: boolean;
  juvenile: boolean;                 // counts as a strike if qualifying; never for 667(a)
  proceedingGroup: string;           // 667(a): one per separately brought and tried case
  allege667a: boolean; sb1393Dismissed: boolean;
  allege6675a: boolean; allege6675b: boolean;
  romeroCountIds: string[];          // Romero dismissal per count (People v. Garcia (1999))
  notEstablishedFor1170h: boolean;   // attorney override, logged as a warning
}

interface CustodyPeriod { from: string; to?: string }   // inclusive; open = through today
interface Scenario {
  id: string; name: string; sentencingDate?: string;
  dob?: string;                      // for under-26 youth (1170(b)(6)(B)); optional
  priorPc290: boolean;
  priors: Prior[]; counts: Count[];
  custody: { mode: 'dates' | 'days'; periods: CustodyPeriod[]; days: number[]; preOct2011?: boolean; rateOverride?: number };
  factors: { aggravating: string[]; mitigating: string[]; lowTerm: string[]; mit1385c: string[]; notes: string };
  instructions: { extra: string[] };   // scenario-level CALCRIM picks (defenses, general instructions)
  release: { cdcrGroup: 'A1' | 'M' | 'F'; showProjection: boolean };
  updatedAt: string;
}
interface Case { id: string; last: string; first: string; middle?: string; caseNo?: string; status: 'Open' | 'Closed'; createdAt: string; scenarios: Scenario[]; activeScenarioId: string }
```

---

## 5. Sentencing rules (the engine)

Apply these steps per scenario, in this order. Each step writes to the audit trail with its citation.

### 5.1 Resolve each count's punishment

1. **17(b):** if `reduced17b` and the offense is a wobbler, use its M row. Felony enhancements stop applying.
2. **Options:** apply `optionIndex` (degree etc.) or `murderTerm`.
3. **Attempts (PC 664):**
   - `half`: halve the triad. Store as `Term`; leftover days are allowed.
   - `murder_unpremeditated`: **5/7/9 years** (664(a)).
   - `murder_premeditated`: **life** (7-year minimum, PC 3046). Use **15-to-life** if the attorney marks a peace officer, firefighter or custodial officer victim (664(e)/(f)).
   - `life_offense` (the completed crime carries life or death): **5/7/9** (664(a)).
   - `builtin` (the statute has its own attempt punishment, e.g., PC 455, 217.1(b), 136.1): use the row as is. Default the attempt mode from the row: if the description starts with "ATT", it's built in.

### 5.2 Term choice: SB 567, *Wiley*, *Hilburn*

- The default is **Middle**.
- **Upper** stays locked (base offenses and enhancement triads alike, per PC 1170(b)(1)–(3) and 1170.1(d)(2)) until `upperBasis` is `stipulated`, `jury`, or `court_after_waiver`.
- `certified_record_fact_of_conviction` unlocks Upper **only** for the bare fact of a prior conviction. CRC 4.421(b)(2), (b)(3) and (b)(5) stay locked (*People v. Wiley* (2025) 17 Cal.5th 1069; *Erlinger v. U.S.* (2024)).
- If `lowTermFactors` is checked (1170(b)(6): trauma, youth under 26 at the offense, or intimate-partner violence or trafficking that contributed), highlight **Low** as presumptive. **Middle stays allowed** without jury proof, on a court finding that the low term would be contrary to the interests of justice (*People v. Hilburn* (2023) 93 Cal.App.5th 189). Don't lock Middle.
- If `dob` is set, compute age at the offense date and suggest the youth factor; never set it automatically.

### 5.3 Classification (after enhancements are attached)

- **Effective serious** = the row's `serious` is "Y", or "C" with `conditionalProved.serious`, **or** an imposed or punishment-struck enhancement makes it serious.
- **Effective violent** works the same way with `violent`, including enhancement-driven 667.5(c)(8).
- **Attempts:**
  - Serious carries over under 1192.7(c)(39), unless the offense is an assault (the (c)(39) carve-out).
  - Violent does **not** carry over: 667.5(c) has no general attempt clause. The exceptions are attempted murder (667.5(c)(12)) and enhancement-driven violent status.
- Classification uses enhancements whose status is `imposed` or `punishment_struck`. A punishment-struck enhancement keeps its true finding; a `dismissed` one doesn't.

### 5.4 Strikes (per count)

- **Effective strikes for a count** = priors with `isStrike` whose `romeroCountIds` doesn't include the count.
- **1 strike:** double the base term and the subordinate 1/3 term (PC 667(e)(1), 1170.12(c)(1)). **Never double enhancements.**
- **2+ strikes (Prop 36, 2012):** use third-strike sentencing only if:
  - the count is effectively serious or violent, **or**
  - one of the count's `prop36Exceptions` is checked (1170.12(c)(2)(C)(i)–(iii)), **or**
  - any prior `isSuperStrike` ((c)(2)(C)(iv)).
  
  The term is an **indeterminate life term** whose minimum is the greatest of: 3× the term otherwise provided; 25 years; or the 1170 term including enhancements (1170.12(c)(2)(A)(i)–(iii)). Otherwise, sentence the count as a second strike (2×).
- Mandatory consecutive sentencing under strikes (667(c)(6)–(7)) applies when counts weren't committed on the same occasion or out of the same operative facts. Show it as a checkbox per count that forces CS and is explained in the audit trail.

### 5.5 Determinate aggregation (PC 1170.1)

1. **Candidates:** convicted, determinate felony counts in mode `CS`. CC, stayed, full-term and indeterminate counts are excluded.
2. **Principal term (auto):** the count with the **greatest term including its own conduct enhancements**, computed after strike doubling and Romero (1170.1(a)). `principalOverride` wins, but shows a warning. Recompute on every change, because the principal can flip.
3. **Principal:** the chosen term at 100%, plus its conduct enhancements at 100%.
4. **Subordinates:** **1/3 of the middle term** (×2 with an effective strike), plus 1/3 of each conduct enhancement (enhancements never doubled). The exception is when the enhancement statute requires full terms.
5. **Full-term consecutive** (`FULL_TERM_CS`): the chosen term at 100% (doubled with a strike), plus enhancements at 100% (1170.1(h)). Kept outside the principal/subordinate chain.
6. **654 groups (AB 518):** the user picks which count in the group is executed; the others are `STAYED_654` and add 0. Never automatically stay the shorter term.
7. **Status enhancements:**
   - **667(a)(1):** 5 years per qualifying `proceedingGroup` (adult, serious prior, not SB 1393-dismissed). Add it **only if a current count is effectively serious**. Add it **once** to the determinate total (*People v. Sasser* (2015) 61 Cal.4th 1), **but** add it to **each** third-strike count's term (*People v. Williams* (2004) 34 Cal.4th 397).
   - **667.5(a):** 3 years per qualifying prior term.
   - **667.5(b):** 1 year, only for a prior sexually violent offense.
8. **Misdemeanors:** sum days for CS misdemeanor counts. Show them separately (e.g., "544d"). CC misdemeanors add 0.
9. **Indeterminate:** collect life terms, 12022.53(d), alternative schemes and third strikes into an indeterminate summary. Display "X years determinate **+** Y-to-life". Under PC 669, the determinate term is served first.

### 5.6 Alternative penalty schemes

PC 667.61 and 186.22(b)(4) **replace** the count's base term with the life term; they don't add to it. They are **not** enhancements, so the 1385(c) banner and the stacking rules don't apply to them.

### 5.7 Enhancement validation (warnings, not silent fixes)

- **PC 1170.1(f)/(g):** at most one GBI and one weapon/firearm enhancement imposed per offense (the greatest). Warn if there are more. One weapon plus one GBI on the same count is allowed (*People v. Ahmed* (2011)).
- **PC 12022.53(f):** a 12022.7/12022.8/12022.9 enhancement can't be added to 12022.53(d); only one 12022.53 enhancement per crime; other firearm enhancements get imposed and stayed.
- **PC 12022.7(g):** blocked on completed murder or manslaughter (187, 191.5, 192, 192.5) and on 451/452. **Allowed on attempts** (*People v. Ackerman* (2024)). For subdivisions (a)–(d), show a warning (not a block) when GBI is an element of the offense.
- **Required base offense:** warn when an enhancement is attached to an offense it doesn't apply to (catalog field).
- **Firearm step-down:** for 12022.53, allow a lesser 12022.53 subdivision (*People v. Tirado* (2022) 12 Cal.5th 688) or a lesser firearm enhancement under another statute (*People v. McDavid* (2024) 15 Cal.5th 1015). For non-firearm enhancements, there's **no** step-down by those cases' authority. Label any "lesser" what-if as attorney-supplied.
- **PC 1385(c) banner:** show it when more than one enhancement is alleged, or when an enhancement takes the total over 20 years. Wording: *"The court must give great weight to proven mitigating circumstances (People v. Walker (2024) 16 Cal.5th 1024); this is not a rebuttable presumption. Prior strikes are governed by Romero / PC 1385(a), not 1385(c)."*

### 5.8 Place of confinement

The sentence is served in **county jail under 1170(h)** only if **all** of these hold. Otherwise it's **state prison**, and the whole aggregate goes there (1170(h)(9)).

- every convicted felony count has `pc1170h` true;
- no current count is effectively serious or violent;
- no prior has `isSeriousOrViolent`, unless the attorney checked `notEstablishedFor1170h`. **A Romero dismissal does not restore 1170(h)** (the prior is a sentencing factor that isn't stricken by 1385; *People v. Griffis* (2013) 212 Cal.App.4th 956; *In re Varnell* (2003));
- no current count requires PC 290 registration (`sexReg` "Y", or "C" proved) and `priorPc290` is unchecked;
- no 186.11 aggravated white-collar enhancement, and no HS 11370.4 weight enhancement (state prison required since Prop 36 (2024)).

For 1170(h) sentences, show the split-sentence option (1170(h)(5)) as an advisory field: the attorney enters how much is mandatory supervision.

### 5.9 Prop 57 (advisory flag)

Show **Prop 57: not eligible** when any convicted count is effectively violent, **including a count stayed under 654** (CDCR regs; *In re Mohammad* (2022) 12 Cal.5th 518). Otherwise show "eligible (nonviolent offender)". Label it advisory.

### 5.10 Presentence credits (court-determined, statutory)

- **Actual days:** each period counts both its first and last day (PC 2900.5). Merge overlapping periods. **Sum all periods before computing conduct credit** (*People v. Culp* (2002) 100 Cal.App.4th 1278).
- **Rate:**
  - **0%** if any convicted count is murder (PC 187, completed), **even if stayed** (PC 2933.2(c); *People v. Duff* (2010) 50 Cal.4th 787).
  - Otherwise **15%** if any convicted count is effectively violent, **even if stayed** (PC 2933.1(c); *Duff*'s reasoning, plus *In re Pope* (2010) 50 Cal.4th 777 for 2933.1(a)). Use `floor(actual × 15 / 100)`; the cap applies to all presentence days (*People v. Ramos* (1996)).
  - Otherwise **PC 4019(f):** `floor(actual / 2) × 2`.
- **Port Open P.C.'s `TIERS` table exactly** (0%, 15%, 20%, 33% for custody before Oct. 1, 2011, and 50%), with its notes, so both tools give the same numbers. Allow a manual rate override, shown as an override in the audit trail.
- Add to `OPEN_QUESTIONS.md`: Open P.C.'s 4019 formula has no 4-day minimum (former 4019(e)). The attorney should decide whether to add it, in both tools together.

### 5.11 Release date (estimate, always labeled)

- Convert the determinate term to days with **real calendar math**: add years/months, then days, starting from the sentencing date or today (port Open P.C.'s `DateMath.addYMD`). Show the start date, end date and day count.
- **County jail (1170(h) or misdemeanor):** remaining days at the same 4019 rate. Port Open P.C.'s `computeRelease` binary search ("fewest actual days *a* with a + credit(a) ≥ rest").
- **State prison:** post-sentence credits come from CDCR regulation (Cal. Const., art. I, § 32(a)(2); 15 CCR § 3043.2), **not** from statute. Show them as a separate, labeled "CDCR projection" panel: a **range** from 0% credit (latest date) to the group's maximum rate (earliest date), and never a single midpoint. Rates in `src/data/cdcrCredits.ts`, dated, each with its citation (verify against the current regulation in Phase 4):

| Group | Nonviolent | Violent |
|---|---|---|
| A1/A2/B/D1 standard | 50% (1:1) | 33.3% (1:2) |
| M minimum custody | 66.6% (2:1) | 33.3% (1:2) |
| F fire camp | 66.6% (2:1) | 50% (1:1) |

- Hide the CDCR panel when an indeterminate term is present (show "parole eligibility depends on the minimum term; not estimated").
- In the printed report, the CDCR projection is **off by default**. When turned on, it prints on its own final page with an "advisory, not court-determined" banner.

### 5.12 Flags panel ("consequences")

Derived from the data, advisory only. Show:
- a new strike if a convicted count is effectively serious or violent;
- PC 290 registration;
- state prison vs. 1170(h), with the reason;
- the presentence credit rule and why;
- Prop 57 status;
- any super-strike;
- probation hints. These are enhancement-driven presumptive or statutory bars the attorney should check, shown with citations and an "attorney to confirm" label. Examples: 1203(e)(2) for use of a deadly weapon, 1203(e)(3) for GBI, 1203.06 for firearm use.

---

## 6. Screens (CrimeTime parity, faster)

1. **Case list:** a search box (last name or case number); "Add case"; a table of Last, First, Middle, Case #, Created, Status; and View / Edit / Delete. Delete asks for confirmation. A footer has Export / Import.
2. **Case workspace:**
   - **Top bar:** a "‹ Cases" button, the client name, a Scenarios menu (switch, new, clone, rename, delete), and "Create Reports".
   - **Body:** collapsible sections: **Charges · Tools & Settings · Aggravation & Mitigation · Custody Credits · Release Date · Flags · Jury Instructions**.
   - **Right rail:** a sticky **summary card** that's always visible: Principal base, Principal enhancements, Subordinate terms, Status enhancements, **Aggregate determinate**, Misdemeanors (days), Indeterminate, Place of confinement, Prop 57, Credits rule. Each line has a "Why?" that opens its audit trail.
3. **Charges table:**
   - **Header:** a Prior Strikes control (0 / 1 / 2+) that opens the Priors drawer, and "+ Add charge".
   - **Columns:** #, Section, Description, F/M, a **[Low | Mid | Up]** segmented control (locked buttons show a lock and a tooltip with the reason), P/S badge, CS/CC/654/Full, Term. A row's flags (S / V / Strike / 1170(h) / 290 / Wob) appear as small pills, and their `notes` show on hover.
   - **Enhancements:** indented under their count, each with its own term control and status.
   - **Add charge:** an autocomplete over all F/M rows. Normalize the input ("245a1" → 245(a)(1); "664/187" → attempt mode). Enter adds; arrow keys pick. Show the F and M rows of a wobbler together.
   - **Each count row** has an "Elements" button. It opens that count's CALCRIM elements as a numbered list, with the instruction number and title.
4. **Aggravation & Mitigation:** checklists from `src/data/factors.ts` (CRC 4.421, 4.423, 1170(b)(6), 1385(c)(2)), each with a proof-basis selector where relevant, plus free-text notes. Each aggravating factor shows its CALCRIM instruction (3224–3238) and opens it.
5. **Custody Credits:** port Open P.C.'s custody tab (date periods or day counts, overlap warning, rate pills with notes). Pre-fill the rate from §5.10.
6. **Release Date:** the term in days, presentence credit, balance, county-jail estimate *or* the CDCR range panel, and a sentencing-date picker.
7. **Jury Instructions:** the scenario's instruction list. It's built from the counts and enhancements (automatic suggestions plus the attorney's edits), plus scenario-level extras. Search covers all instructions by number, title or text. Each item opens a reader with tabs for Instruction / Bench Notes / Authority / Related Issues, and the history line and source edition shown at the top. Bracketed options are shown as written.

**Speed requirements:** every change recalculates in under 50 ms; there's no "calculate" button; everything works with the keyboard.

---

## 7. Reports

A **"Create Reports"** dialog with a scenario picker, "Select all", and these sections:
- Cover page
- Incarceration summary
- Custody credits & release date
- Flags (consequences)
- Factors in aggravation & mitigation
- **Elements:** per count, the CALCRIM number, title and numbered elements
- **Jury instructions:** the full text of the scenario's instructions, with a toggle to include bench notes and authority (off by default)
- Punishment text
- Statute text (from Open P.C.'s `texts.json`)
- CDCR projection (off by default; its own page)

The **Incarceration summary** is a black-and-white table with these columns: #, Section, Description, Status, P/S, Low, Mid, Upper, CS/CC, Term. Enhancements are indented under their count. Below the table come the summary blocks: Principal base term, Principal conduct enhancements, Subordinate terms, Subordinate conduct enhancements, Status enhancements, **Aggregate term**, Misdemeanor, Total indeterminate, LWOP, Death.

Every page carries a footer with the scenario name, the date printed, the Open P.C. data date (from `meta.generated`), the CALCRIM edition, and "Estimate. Verify against current law." Print through `@media print`; test in Chrome and Safari print-to-PDF.

---

## 8. Storage, privacy, distribution

- **IndexedDB** holds the cases. Autosave on change.
- **Export / Import:** a `.opensentence.json` file with a `schemaVersion`. On import, confirm before replacing anything; merging matches cases by id.
- **Optional passphrase encryption** of exports: WebCrypto, PBKDF2-SHA-256 with 600,000 iterations, a random 16-byte salt, and AES-GCM with a random 12-byte IV. Store the salt, IV and header in the file, and pass the stored header bytes as AES-GCM additional data. Show the warning "a lost passphrase can't be recovered".
- **No network:**
  - The app code never calls `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon` or `EventSource`. A Vitest test scans `dist/` for those names (except in vendor code that's provably unused) and fails if any appear.
  - The hosted build sets a strict CSP in Netlify `_headers` (`default-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'`).
  - The single-file build runs from disk with no CSP meta tag (inline scripts make one fragile). The no-network test covers it.
- **Storage check:** on startup, write, read and delete a test key in IndexedDB. If that fails (e.g., private browsing, or Safari opening the file from disk), keep working in memory and show a banner: "Storage unavailable — export before closing."
- **Deploy:** Netlify (publish `dist/`), plus a GitHub Release with the `OpenSentence.html` single file attached.
- **CI** (GitHub Actions): `npm ci`, `npm run sync-data -- --check` (fails if the generated data is stale for the pinned submodule), `npm run typecheck`, `npm test`, `npm run build`.

---

## 9. Phases and checkpoints

### Phase 0: Repo + data (short)
- Scaffold the stack (§3), `OPEN_QUESTIONS.md`, licenses, the pre-commit PII hook, CI.
- Add the submodule, `sync-openpc.mjs`, the punishment parser and its "every row parses" test, and the enhancement catalog.
- Run the CALCRIM ingest (§2.5) and the automatic statute matching, and seed `calcrimMap.ts`. The attorney puts the two PDFs in `vendor/calcrim/` first; if they're missing, ask.
- Port `dates.ts` and the custody `TIERS`.

✅ **Checkpoint 0:** report the counts (offenses, enhancements, CALCRIM instructions, how many felony rows matched an instruction). Then list four things:
1. every allowlisted (unparsed) row with its reason;
2. every "options" row;
3. the catalog entries marked "needs review";
4. the suggested CALCRIM instructions for the 150 most-used felony sections, as a table of Open P.C. id, section, description, and suggested numbers and titles.

**The attorney reviews these lists; nothing else.**

### Phase 1: Engine + golden tests
- Implement `src/engine/` per §5, pure functions only.
- Write the golden tests in §10 **first**, then make them pass. Add a test for every rule in §5 with at least one positive and one negative case.

✅ **Checkpoint 1:** print a table of every golden test with its inputs, expected value and actual value, for attorney review.

### Phase 2: Case list + storage
- Case list screen, IndexedDB, autosave, export/import, encryption, storage check.

✅ **Checkpoint 2:** a quick click-through.

### Phase 3: Charges workspace
- Scenarios; the charges table with nested enhancements; the priors drawer; Tools & Settings; the summary card with "Why?" audit trails; the add-charge autocomplete.

✅ **Checkpoint 3:** a live what-if walkthrough. The attorney toggles Romero, 17(b), 654 groups, upper-term locks, a 12022.53 step-down and attempt modes, and watches the principal re-elect itself.

### Phase 4: Credits, release, factors, flags, instructions
- The custody section (ported from Open P.C.); release date and the CDCR panel (verify the table against current 15 CCR § 3043.2 and record the date verified); the Aggravation & Mitigation checklists with their CALCRIM links; the flags panel; the Elements view and the Jury Instructions section with its reader and search.

### Phase 5: Reports
- The report dialog, print layout, page breaks, footer.

✅ **Checkpoint 5:** the attorney prints the golden case and one real-looking (synthetic) case to PDF in Chrome and Safari.

### Phase 6: Ship
- Single-file build, Netlify deploy, GitHub Release, README with a disclaimer ("Attorney tool; estimates; verify against current law"), and an accessibility pass (labels, focus order, contrast).

---

## 10. Golden tests (`src/engine/__tests__/golden.test.ts`)

All of these use synthetic names. The numbers follow the rules in §5. If a test seems wrong, **stop and ask**; don't change the expected value.

1. **Baseline (CrimeTime screenshot case).** 1 prior strike.
   - **Count 1:** 664/192(a), attempt `half` → 18/36/66 months; Low (18) × 2 = **36**. Enhancements: 12022.5(a) Low **36**, plus 12022.7(a) **36**. Principal total **108**.
   - **Counts 2–4:** 29820, 25400(a)(2), 30305(a)(1), each 16/24/36, CS. 1/3 of 24 = 8, × 2 = **16** each (**48**).
   - **Counts 5–6:** misdemeanors 180 days + 364 days, CS.
   - **Expect:** principal base **36m**; principal enhancements **72m**; subordinates **48m**; aggregate **156m (13y)**; misdemeanors **544d**; state prison (strike prior); Prop 57 not eligible (12022.5 → violent); presentence rate **15%**.
2. **Bare attempted voluntary manslaughter.** 0 strikes, Middle.
   - **Expect:** **36m**; effectively serious **yes** ((c)(39)); violent **no**; rate **4019**; Prop 57 eligible.
3. **Attempted assault.** 664/245(a)(1), Middle.
   - **Expect:** 24/36/48 halved → 12/18/24; **18m**; serious **no** (assault carve-out).
4. **Attempted murder.**
   - Unpremeditated: **5/7/9 years**; violent (667.5(c)(12)); rate **15%** (not 0%).
   - Premeditated: **life (7-year minimum)**; rate **15%**.
5. **Principal flip.** Count 1: 245(a)(1) Upper (48, upper basis = stipulated) + 12022.7(a) (36). Count 2: 211 second degree Upper (60, stipulated). Both CS, 0 strikes.
   - **Expect:** Count 1 principal: 84 + 1/3 of 36 (12) = **96m**.
   - Then dismiss the 12022.7(a). **Expect:** Count 2 becomes principal: 60 + 1/3 of 245's middle 36 (12) = **72m**.
6. **654 and the credits rule.** Count 1: 211 second degree Middle (36). Count 2: 245(a)(1), same 654 group.
   - Pick Count 2 as executed. **Expect:** **36m** (Count 2's middle term). The presentence rate is **still 15%**, because the stayed 211 is a violent conviction (*Duff*/*Pope*). Prop 57 not eligible.
7. **Third strike.** 2 strike priors, in separately tried cases, both serious, with 667(a) alleged. Current: 459 first degree, Middle.
   - **Expect:** an indeterminate minimum of **25** (25 is greater than 3 × 48 months = 12 years), **plus 10 years** of 667(a) on that count (*Williams*); the determinate is served first (PC 669).
8. **Prop 36 (2012) second-strike fallback.** 2 strike priors. Current: 496(a) felony Middle; not serious, no exceptions, no super-strike.
   - **Expect:** **48m** (24 × 2); state prison (prior serious/violent, 1170(h)(3)).
9. **Romero doesn't restore 1170(h).** 1 strike prior, Romero granted on the count. Current: 460(b) second-degree burglary Middle (1170(h)).
   - **Expect:** **24m** (not doubled); **state prison**.
   - With `notEstablishedFor1170h`, expect **county jail 1170(h)**, plus a warning in the audit trail.
10. **County jail plus release estimate.** 0 priors. 460(b) Middle (24 months). Custody periods 2026-01-01→2026-01-03 and 2026-02-01→2026-02-05.
    - **Expect:** actual **8** (3 + 5, summed per *Culp*); conduct **8**; presentence total **16**; county jail 1170(h); a release estimate using the 4019 binary search.
11. **15% rounding.** 101 actual days, violent count → conduct **15**.
12. **Misdemeanor cap.** A "1-365 DA JAIL" row → **364 days** (PC 18.5).
13. **SB 567 lock.** Upper is not selectable with `upperBasis: 'none'`. It is selectable with `'jury'`. `'certified_record_fact_of_conviction'` with a 4.421(b)(2) factor stays locked.
14. **Stacking.** 12022.53(d) plus 12022.7(a) on one count → a warning (12022.53(f)); the total is still computed with both terms. 12022.5(a) plus 12022.7(a) → allowed.
15. **12022.7(g).** 12022.7(a) on completed 192(a) → blocked. On 664/192(a) → allowed (*Ackerman*).
16. **Alternative scheme.** 288(b)(1) with 667.61 at 25-to-life → the count's term is **25-to-life**, *not* a triad plus life; no 1385(c) banner for it.
17. **667(a) once, for a determinate sentence.** 1 strike prior (serious, 667(a) alleged). Two current serious counts, CS.
    - **Expect:** 667(a) adds **60m once** (*Sasser*).
18. **Flag "C" handling.** A count whose `violent` is "C": rate **4019** until `conditionalProved.violent` is checked, then **15%**.
19. **CALCRIM suggestions.**
    - A 211 count suggests **1600**.
    - 664/192(a) suggests **460** plus the voluntary manslaughter instruction.
    - Adding 12022.5(a) adds **3146**; adding 12022.7(a) adds **3160**.
    - Removing a suggestion for one count doesn't affect the others.
    - The Elements view for 1600 shows **6** elements.

---

## 11. Definition of done (v1)

- Every golden test and rule test passes. The attorney has signed off at Checkpoints 0, 1, 3 and 5.
- A case entered in CrimeTime and in OpenSentence gives the same aggregate term (spot-check 5 real cases privately, **never committed**). Any difference is either an OpenSentence bug or a documented reason OpenSentence is right.
- The single-file build works from disk, offline, in Chrome and Safari.
- `OPEN_QUESTIONS.md` lists every unresolved legal question, so none of them hide in code.
