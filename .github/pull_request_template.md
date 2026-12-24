## What changed?

- Summarize the wrapper/orchestrator/UI change concisely.
- Link any related PubBug seam PR or commit using explicit URLs.

## Verification

- [ ] `npm run check` passes
- [ ] `npm run test:unit` passes
- [ ] `PUBBUG_BIN=/path/to/pubbug/bin/pubbug.mjs npm test` passes against the target PubBug seam branch
- [ ] Privacy boundary preserved (`engine.allow_network: false`, no remote upload of unpublished dissertation text)
- [ ] No personal filesystem paths, machine hostnames, or consumer email addresses introduced (`node scripts/check-hygiene.mjs`)
