# OpenSentence

A California felony sentencing calculator and what-if scenario builder for attorneys. It runs entirely in the browser
and sends nothing anywhere. **Status: the data, sentencing engine, case list and charges workspace are built. Credits, release dates, jury instructions and reports come next.**

> Attorney tool. Results are estimates. Verify against current law.

## Development

Needs Node 22+. `git clone --recurse-submodules`, then:

| Command | What it does |
|---|---|
| `npm install` | Install, and turn on the pre-commit hook |
| `npm run dev` | Local app |
| `npm test` / `npm run typecheck` / `npm run build` | Checks and build |
| `npm run sync-data` | Re-extract charge data after updating `vendor/OpenPC` |
| `npm run ingest-calcrim` | Rebuild the jury instructions (needs Python 3, poppler, and the PDFs in `vendor/calcrim/`) |
| `npm run checkpoint0` | Regenerate `docs/checkpoint-0.md` |

See `BUILD_PLAN.md` for the design and `OPEN_QUESTIONS.md` for unresolved legal questions. Licenses: `LICENSE`, `LICENSE-DATA.md`.
