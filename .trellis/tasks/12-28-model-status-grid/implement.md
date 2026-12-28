# Implementation

1. Add focused regression cases for grid cardinality, durations, shared boundaries, missing history, mixed failures and legacy aggregation.
2. Extend the controller aggregation and fixed-grid opt-in query.
3. Update public site types, default range, grid, interval details, legend and bilingual copy.
4. Verify backend regressions, site type checks, lint, production build and browser interaction/responsive behavior.
5. Review the diff, record verification, commit all working-tree changes and push the current branch.

## Boundary

Expected production changes: `controller/state_monitor.go`, `site/src/lib/api.ts`, `site/src/components/StatusMonitor.tsx`. Keep backend regressions together in `controller/state_monitor_test.go` and site UI regressions in one component-specific test file. Do not alter database access, unrelated pages, package dependencies or production services.

## Verification

- Go 1.26.12: `GOMAXPROCS=2 go test -p 2 ./controller -run '^TestStateMonitor' -count=1` passed. `go build -p 2 ./controller` passed.
- Bun 1.4.4: from `site/`, `bun test src/components/__tests__/status-monitor.test.mjs` passed (6 tests, 25 assertions); `bun run check` passed (no errors or warnings; one async-conversion suggestion); `bun run build` passed.
- `bun x oxlint@1.93.0 -c web/.oxlintrc.json site/src/components/StatusMonitor.tsx site/src/lib/api.ts site/src/components/__tests__/status-monitor.test.mjs` and `git diff --check` passed.
- Playwright 1.61.1 with Chromium against the generated static site, with deterministic API fixtures: all four ranges keep 72 cells per model; matching boundaries; gray missing history; yellow mixed failures/red complete failures; selected details; arrow/Home/End navigation; live language change; stale-request protection; request failure/retry; disabled monitoring. All passed, with no browser exceptions. At both 375px and 320px, all 72 columns remain visible without horizontal overflow.
- Local screenshots and the browser verification script are under ignored `.local-tests/model-status-grid-*` paths. Browser checks did not access or modify production state.
- A broad `go build ./...` attempt stopped at the pre-existing missing generated console assets: `main.go:45:12: pattern web/dist: no matching files found`. The changed controller package builds and its tests pass; the independent public site production build passes. No database access/schema changes or independent module changes require an additional database/module build matrix.
- No production deployment or restart was performed. The API backend and public site should be released together; the site shows a retry state against an older API.
