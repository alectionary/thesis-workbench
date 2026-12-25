# Agent Instructions (`thesis-workbench`)

1. **Bounded context:** `thesis-workbench` owns the living dissertation workspace (`thesis.yaml`, per-chapter hash caching, exhibit-to-output staleness tracking, approved compute job runs, cross-chapter rollup, disagreement/blocker triage, Verification Report export, and the local `127.0.0.1` UI). Do **not** duplicate PubBug's statistical/forensic detectors here; call local PubBug via `src/pubbug-adapter.mjs`.
2. **Local-only privacy boundary:** Unpublished dissertations must never be uploaded to `pubbug.org` or any remote API. Always preserve `engine.allow_network: false` and strip `PUBBUG_API_URL` / `PAPERCVE_API_URL` when invoking PubBug.
3. **No silent execution of user scripts:** Declared `jobs` in `thesis.yaml` require explicit `--approve` before executing.
4. **Verification before committing:**
   - Run `npm run check`, `npm run test:unit`, `npm run test:contracts`, `npm run test:adapters`, and `node scripts/check-hygiene.mjs`.
   - When a local PubBug checkout is available, run `PUBBUG_REQUIRE_LIVE=1 PUBBUG_BIN=/path/to/pubbug/bin/pubbug.mjs npm test`.
   - Keep tests organized by migration tier (`tests/unit/`, `tests/contracts/`, `tests/adapters/`, `tests/e2e/`) as documented in [`tests/MIGRATION-MAP.md`](tests/MIGRATION-MAP.md).
5. **Commit identity:** Commit as `alectionary` with a `*@users.noreply.github.com` address and enable `.githooks` (`git config core.hooksPath .githooks`).
6. **Agent skill:** The dissertation checking workflow skill lives at [`.agents/skills/dissertation-check/SKILL.md`](.agents/skills/dissertation-check/SKILL.md).
