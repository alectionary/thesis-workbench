# Contributing to Thesis Workbench

## Architecture Rule

**Never duplicate PubBug forensic detectors in this repository.** All arithmetic, statistical, table, spreadsheet, figure digitization, Lean proof, and PDF-link checks belong in `pubbug` and are invoked locally via [`src/pubbug-adapter.mjs`](src/pubbug-adapter.mjs).

## Commit Identity & Privacy Hygiene

Use a GitHub noreply identity for commits in this repository:

```sh
git config user.name alectionary
git config user.email 8605853+alectionary@users.noreply.github.com
git config core.hooksPath .githooks
```

`.githooks/commit-msg`, `.githooks/pre-commit`, and GitHub Actions (`scripts/check-hygiene.mjs`) reject:
- Consumer email domains (`gmail.com`, `outlook.*`, `icloud.com`, `proton.me`, etc.)
- Machine-hostname email domains (`.local`, `.lan`, bare hostnames)
- Personal home-directory paths (`/Users/<name>/...`, `/home/<name>/...`)
- Mac machine name tokens (`MacBook`, `iMac`, `Mac-mini`, `Macmini`)

## Running Tests Against a PubBug Seam PR

Standalone unit tests (no PubBug checkout required):

```sh
npm run check
npm run test:unit
```

Full end-to-end integration tests against any local PubBug checkout or seam PR branch:

```sh
PUBBUG_BIN=/path/to/pubbug/bin/pubbug.mjs npm test
```

You can also trigger the `CI` workflow manually via `workflow_dispatch` with custom `pubbug_repo` and `pubbug_ref` inputs to validate any PubBug seam branch in GitHub Actions.
