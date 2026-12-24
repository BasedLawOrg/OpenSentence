# OpenSentence

A free California felony sentencing calculator for attorneys. Enter the charges, enhancements and priors, and see the total term, how it was reached, and the authority for each step. Compare scenarios side by side, then print a report.

It runs in your browser. Nothing you enter is sent anywhere, and there is no account.

> **Attorney tool. Results are estimates. Verify against current law.**
> OpenSentence is not legal advice and is not a substitute for reading the statutes. Sentencing law changes, and charge data can contain errors. Check every figure, citation and jury instruction before you rely on it. The software comes with no warranty (see `LICENSE`).

## Using it

Open [opensentence.netlify.app](https://opensentence.netlify.app). To work offline, download `OpenSentence.html` from the [latest release](https://github.com/BasedLawOrg/OpenSentence/releases/latest) and open it in your browser. It is one file.

**Back up your cases.** They are saved only in the browser you use, on that computer, and clearing your browser data deletes them. Use **Export** on the Cases page to save a copy. You can protect the export with a passphrase, but a lost passphrase can't be recovered. If the app says storage is unavailable, export before you close it.

The offline file and the website keep separate cases, as does each browser. Use Export and Import to move them.

## What it covers

- **Terms:** low, middle and upper terms, attempts, principal and subordinate terms, concurrent and stayed (PC 654) counts, and life terms
- **Enhancements and priors:** conduct and status enhancements, strikes, *Romero* dismissals and PC 667(a) priors
- **Custody credits:** presentence credit, county jail release estimates and an advisory CDCR range
- **Consequences to check:** new strikes, place of confinement, Prop 57 and probation limits
- **CALCRIM:** matched instructions, elements for each count, and the full text

When the law is unsettled or a rule isn't covered, the app shows a warning. [`OPEN_QUESTIONS.md`](OPEN_QUESTIONS.md) lists the open legal questions and how each one is handled.

## Data

- **Charges and statutes:** [Open P.C.](https://github.com/BasedLawOrg/OpenPC), CC BY 4.0
- **Jury instructions:** *Judicial Council of California Criminal Jury Instructions*, 2026 edition and October 2026 supplement

The Cases page shows the date of the charge data, and every report page prints it. Code is MIT licensed. See [`LICENSE-DATA.md`](LICENSE-DATA.md) for the data.

## Development

Needs Node 22+. Clone with `--recurse-submodules`.

| Command | What it does |
|---|---|
| `npm install` | Install, and turn on the pre-commit hook |
| `npm run dev` | Local app |
| `npm test` / `npm run typecheck` | Checks |
| `npm run build` | Hosted build, in `dist/` |
| `npm run build:single` | Offline file, `dist-single/OpenSentence.html` |
| `npm run sync-data` | Re-extract charge data after updating `vendor/OpenPC` |
| `npm run ingest-calcrim` | Rebuild the jury instructions (needs Python 3, poppler, and the PDFs in `vendor/calcrim/`) |

**Never commit client information.** Put names and case numbers in `.pii-blocklist` (gitignored), one per line, and the pre-commit hook rejects any commit that contains them.

**Releasing:** set `version` in `package.json`, run the tests and both builds, and commit. Then tag the commit and attach the offline file: `gh release create v1.0.0 dist-single/OpenSentence.html`. Netlify rebuilds the website on every push to `main`. It reads `netlify.toml`, and `public/_headers` blocks the hosted app from making network requests.

[`BUILD_PLAN.md`](BUILD_PLAN.md) is the design.
