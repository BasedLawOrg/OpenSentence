# Data licenses

## Charge data and statute text

`src/data/generated/openpc.json` and `texts.json` come from Open P.C., extracted unchanged by `scripts/sync-openpc.mjs`:

> Open P.C. data, © 2026 Open P.C. contributors, CC BY 4.0 — https://github.com/BasedLawOrg/OpenPC

License: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See `vendor/OpenPC/LICENSE-DATA.md` for what it covers.
Statute text is from California Legislative Information and offense tables are from the California Department of Justice;
no copyright is claimed in them.

## Jury instructions

`src/data/generated/calcrim.json` contains the *Judicial Council of California Criminal Jury Instructions* (2026 edition
and October 2026 supplement). The publisher claims no copyright in the instructions, bench notes, authority or committee
commentary, and CRC 2.1050 makes them freely available for use and reproduction. The publisher's front matter and its
"Secondary Sources" references are not included. Paragraphs were re-flowed and fill-in blanks shown as `___`.

## Data written for this project

`src/data/enhancements.ts`, `factors.ts` and `calcrimMap.ts` are CC BY 4.0. Code is MIT (see `LICENSE`).
