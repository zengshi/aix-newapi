# Journal - admin (Part 1)

> AI development session journal
> Started: 2026-09-18

---



## Session 1: 固定模型状态时间格
<!-- trellis-session: v=2 fp=6d8a60e37d7fbdf4 -->

**Date**: 2026-12-28
**Task**: 固定模型状态时间格
**Branch**: `main`

### Summary

官网四档时间范围统一为 72 格，默认 24 小时，补充历史聚合状态、粒度和可访问详情；完成后端与官网验证

### Main Changes

- Fixed grid opt-in API preserves legacy consumers and adds interval counts
- Public site shows exact range resolution, missing data and keyboard/touch interval details

### Git Commits

| Hash | Message |
|------|---------|
| `34b56a8f5` | feat(status): render 72 history cells across time ranges |

### Testing

- [OK] Focused Go tests and controller build passed
- [OK] Six Bun tests, site check/build, lint and Chromium desktop/mobile fixture verification passed
- [OK] Full root build blocked by pre-existing missing web/dist; details recorded in task implementation notes

### Status

[OK] **Completed**


## Session 2: Filter retired status models and sort names
<!-- trellis-session: v=2 fp=0153756d930901d6 -->

**Date**: 2026-12-28
**Task**: Filter retired status models and sort names
**Branch**: `main`

### Summary

Deployed model status follow-up: filter persisted monitor entries by active abilities in the same group, sort public model names A-Z, and render monthly no-data cells in light green while preserving counts and descriptions.

### Main Changes

- Reuse the loaded abilities in memory without changing database queries or stored configuration/history; hide qwen3.7-max and qwen3.7-plus.
- Deployed image aix-newapi:aixrelay-status-models-dd480b1a2 and built Astro site; retained rollback container and verified backup at /var/backups/aixrelay/status-grid-20261228T085022Z.

### Git Commits

| Hash | Message |
|------|---------|
| `dd480b1a2` | fix(status): hide retired models and sort model history |

### Testing

- [OK] Focused Go monitor tests, 8 Bun UI/API tests, Astro and TypeScript checks, oxlint, git diff --check and production site/image builds passed.
- [OK] Fixture browser checks passed for monthly styling, language switch, keyboard navigation, stale requests, error/retry and mobile layouts.
- [OK] Live API and Chromium verified 21 active alphabetically ordered models, absent retired Qwens, 72 cells in all four ranges, monthly light-green no-data cells, unchanged success-rate aggregation and legacy hourly grid, 375px/320px layouts, no browser exceptions, matching published HTML and healthy public routes.

### Status

[OK] **Completed**


## Session 3: Fill no-data status cells green in every range
<!-- trellis-session: v=2 fp=7ad9ac4555661e76 -->

**Date**: 2026-12-29
**Task**: Fill no-data status cells green in every range
**Branch**: `main`

### Summary

Changed all 6h/24h/72h/30d history gaps and the no-data legend to solid green, retaining no-data descriptions and actual check statistics; removed the monthly styling condition.

### Main Changes

- Built and published only Astro static files, with backup at /var/backups/aixrelay/status-green-20261229T061924Z.

### Git Commits

| Hash | Message |
|------|---------|
| `6c3bab67f` | fix(status): fill all no-data history cells green |

### Testing

- [OK] 7 Bun tests, Astro/TypeScript checks, oxlint and production build passed; browser checks verified all ranges, no-data green fill, 72 cells, mobile widths, keyboard and language switching. Live public HTML matches the build.

### Status

[OK] **Completed**


## Session 4: Migrate Bifrost provider routing and TTFT fallback
<!-- trellis-session: v=2 fp=782099775f79d5e3 -->

**Date**: 2026-12-29
**Task**: Migrate Bifrost provider routing and TTFT fallback
**Branch**: `main`

### Summary

Deployed direct-provider model fallback for 21 models, preserved disabled Special Offer and aliases, verified 5s/10s switching and reversible three-database migration.

### Main Changes

Migrated the currently exposed Bifrost routing behavior into new-api model fallback and deployed it to production.

- Added per-target `ttft_timeout_ms` (0–600000 ms), shared HTTP SSE startup buffering, per-attempt cancellation, role/Responses metadata handling, embedded startup error detection, bounded buffering, read-idle protection and replay without modifying bytes. Successful output disarms the startup deadline. Existing non-stream requests/no-plan requests keep their request path.
- Extended the existing request-policy editor with the timeout input and all seven translations. Existing shared Input/Label components cover the capability; no duplicate generic component was introduced. Recorded the executable contract in the backend quality spec. Excluded local operator/test tooling from Docker context.
- Imported all 14 configured providers as 16 channels (including separate disabled Special Offer entries), expanded current routing into 23 concrete-model rules: 21 enabled default rules and 2 disabled Special Offer rules. Imported unreferenced deep-off and minimax-off providers disabled. Kept source model aliases and ordered provider chains. Retry budgets are zero; cooldown is zero because the current breaker keys on model/group and would otherwise suppress same-model backups together.
- Disabled the seven old enabled Bifrost-backed channels, retaining their records/history. Bifrost remains running and unchanged. Special Offer remains disabled. Current traffic uses direct provider URLs. Request headers wait at most 300 seconds and stream read-idle is 120 seconds. This migrates routing/TTFT for the currently exposed models; Bifrost semantic caching, connection-pool tuning and all provider transport behavior are not claimed to be identical. Newly exposed model names require corresponding concrete fallback rules.

Validation:

- `GOMAXPROCS=2 go test -p 2 ./relay/channel ./service ./setting/operation_setting ./middleware ./controller`: passed, including fake-time startup/cancellation/read-idle tests.
- `bun run typecheck`: passed. `bun run test src/features/system-settings/request-policies/__tests__`: 4 files / 58 tests passed.
- All seven locales retain existing values and add exactly three translation keys. Changed frontend files pass formatting. Repository-wide lint still fails on existing issues; comparison of affected files against HEAD shows the same five pre-existing findings and no new findings. Optional race execution is unavailable because the machine has no C compiler.
- Isolated real gateway tested ten cases: primary success, HTTP 503 fallback, HTTP-200 startup SSE error, three-provider ordering, alias masking, 5s TTFT (5.01s), 10s TTFT (10.01s), generation beyond TTFT (6.01s), no fallback after output, and client cancellation. Explicit downstream ping setting was enabled during these tests. Consume logs retain the originally requested `gpt-4o` for aliased requests.
- Playwright checked the authenticated editor at desktop/mobile widths: timeout value preserved, no horizontal overflow, no page errors. Screenshots remain under ignored `.local-tests/`.
- Operational GORM transaction was exercised against actual SQLite 3.50.4 (modernc v1.40.1), MySQL 8.4.13 and PostgreSQL 16.14. `sudo python3 .local-tests/run-bifrost-migration.py matrix` ran dry-run/rollback, committed apply, and rollback for each engine, then re-read original channel statuses, credentials, model lists, ability enabled flags and fallback options to verify restoration. No production schema/database-driver changes were made. Production dry-run passed before switch.
- Built linux/amd64 with existing `aixrelay-build-cache` builder and normal caches. Deployed `aix-newapi:bifrost-fallback-20261229`. API readiness, public API, 72-cell monitor history and current 21-model set passed. Real GLM request returned 200 via cn-1; real DeepSeek request returned 200 after fallback to cn-2. Logs confirm direct migrated channel IDs and requested model identity.

Rollback/data:

- Protected backup directory: `/var/backups/aixrelay/bifrost-migration-20261229T063857Z/`. Both full database archives (`new-api.dump`, `bifrost.dump`) were verified with `pg_restore --list`. Includes original container inspections, source config, original channels/options, redacted plan, applied IDs, release manifest and live verification. Credentials remain in root-only files and were not committed.
- New channel IDs: 54–69. Prior container: `new-api-rollback-bifrost-migration-20261229T063857Z` (stopped). The reversible operator script restores original options/channel abilities and disables imported channels; the deployment wrapper automatically restores the prior container and routes on deployment failure.
- Existing unrelated Trellis task `09-18-merge-monitoring` was left in progress.


### Git Commits

| Hash | Message |
|------|---------|
| `7e02b1879` | feat(fallback): support first-token deadlines for provider migration |

### Status

[OK] **Completed**


## Session 5: Move model fallback below Channels
<!-- trellis-session: v=2 fp=bcb8ba4a6f0d76df -->

**Date**: 2026-12-30
**Task**: Move model fallback below Channels
**Branch**: `main`

### Summary

Moved model fallback into channel navigation and replaced numeric channel entry with searchable channel names; deployed and verified.

### Main Changes

- Added /channels/model-fallback with the existing super-admin access restriction and legacy URL redirect; reused SettingsPageFrame and MultiSelect.
- Paginated channel options retain disabled/missing IDs; numeric selections and TTFT settings survive saves; fixed label search, stable draft keys and long-chip sizing; synchronized seven locales.

### Git Commits

| Hash | Message |
|------|---------|
| `32c7b9eee` | feat(channels): move model fallback and select channels by name |

### Testing

- [OK] 97 affected tests passed across nine suites; latest five selector tests passed after final test typing correction. Bun typecheck passed for 1,534 files. All changed TypeScript files passed lint and protected-header format checks.
- [OK] Production Docker build passed using aixrelay-build-cache for linux/amd64. Desktop/mobile Playwright verified production-built assets with fixture API responses, including old URL redirect, sidebar order, numeric save payload, timeout preservation, focus and long names. Existing external Tawk widget requests returned CORS errors; application page errors were zero.
- [OK] Deployed aix-newapi:fallback-channel-menu-20261230 after verified PostgreSQL dump and container snapshot at /var/backups/aixrelay/fallback-channel-menu-20261230T041836Z. Compared channel/fallback snapshots unchanged, preserved environment/mounts/networks/restart settings and running Bifrost, confirmed public API and 21-model 72-cell 30-day history. Previous container retained for rollback.

### Status

[OK] **Completed**


## Session 6: Fallback log visibility and routing topology
<!-- trellis-session: v=2 fp=aac8da62ee928407 -->

**Date**: 2026-12-30
**Task**: Fallback log visibility and routing topology
**Branch**: `main`

### Summary

Added routing topology preview and hid internal fallback failures from user log APIs; deployed and verified.

### Main Changes

- Kept intermediate errors as admin evidence; user list, token history, pagination and export show only terminal results, with compatibility for recovered legacy logs and visible ingress rejections.
- Reused lazy-loaded Canvas, Node and SettingsCard for an editable routing preview; semantic detail keys prevent duplicate model-name warnings; synchronized all seven locales while preserving existing translations.

### Git Commits

| Hash | Message |
|------|---------|
| `f13da4930` | fix(fallback): hide internal attempts from user logs |

### Testing

- [OK] 98 frontend tests passed across nine suites; typecheck passed for 1535 files; changed TS files passed lint and formatting. Desktop/mobile local and production-asset browser checks passed with zero application console or page errors.
- [OK] Go fallback/log/export tests passed against SQLite 3.50.4, MySQL 8.4.13, PostgreSQL 16.14 and ClickHouse 25.3.14.14 using AUDIT_MYSQL_DSN, AUDIT_POSTGRES_DSN and AUDIT_CLICKHOUSE_DSN; no schema migration was introduced.
- [OK] Built linux/amd64 image with aixrelay-build-cache. Gateway integration confirmed recovered requests have admin/user row counts 2/1 and exhausted requests 3/1. Deployed after verified dump and container snapshots in /var/backups/aixrelay/fallback-visibility-topology-20261230T065843Z; rollback container retained. Routing configuration and Bifrost unchanged; 21-model status checks and two live model calls passed; token logs each returned one consume record.

### Status

[OK] **Completed**


## Session 7: Unify public pricing navigation
<!-- trellis-session: v=2 fp=5097aa778ff6784f -->

**Date**: 2026-12-30
**Task**: Unify public pricing navigation
**Branch**: `main`

### Summary

Unified console pricing links with the canonical Astro pricing document and deployed the fix.

### Main Changes

- Pricing header entries use existing same-tab document navigation; homepage calls to action, overview quick actions, vendor directory links and details back action use reloadDocument. Preserved model detail routes, pricing access flags, billing and existing translations.

### Git Commits

| Hash | Message |
|------|---------|
| `e68ac2baf` | fix(pricing): use canonical directory navigation |

### Testing

- [OK] 221 tests passed across 12 affected frontend suites; typecheck passed for 1536 files; affected TypeScript files passed lint and protected-header formatting. Regression tests failed before and passed after the navigation fix.
- [OK] Playwright local and production-asset checks observed a real same-tab document request to /pricing and the same canonical Astro title/content after reload, with zero page exceptions. Built linux/amd64 using aixrelay-build-cache and deployed aix-newapi:canonical-pricing-20261230 after verified database dump/container backup at /var/backups/aixrelay/canonical-pricing-20261230T081548Z. Retained rollback container; routing, running Bifrost and 21 monitored models remained unchanged.

### Status

[OK] **Completed**


## Session 8: Split public and administrator model pricing
<!-- trellis-session: v=2 fp=195dfd483816ed9c -->

**Date**: 2026-12-30
**Task**: Split public and administrator model pricing
**Branch**: `main`

### Summary

Deployed separate model-pricing and native administrator pricing pages, using New API billing expressions and current group rates for cache-aware prices.

### Main Changes

- Public directory moved to /model-pricing; native /pricing and detail URLs resolve sessions and require administrator access, with a server-protected /api/pricing/admin endpoint.
- Reused the console AST parser, cache modes and TTL multipliers; added cache read/write rates, all tiers, explicit-zero and small-price handling, authenticated group rates and quota_per_unit metadata. Historical log snapshots and settlement remain unchanged.
- Deployed aix-newapi:split-pricing-20261230 with coordinated Astro, docs-link and Nginx updates. Backup: /var/backups/aixrelay/split-pricing-20261230T091825Z; rollback container retained. Routing, channel and pricing snapshots match, and Bifrost is unchanged.

### Git Commits

| Hash | Message |
|------|---------|
| `0dcc76be1` | feat(pricing): split public and admin pricing with cache rates |

### Testing

- [OK] Backend real-router tests passed for guest, user, admin, root, expired, revoked and disabled credentials, plus no-store and quota metadata.
- [OK] 19 site tests, 207 web pricing/navigation/overview tests and 8 updated guard tests passed. Astro check, frontend typecheck, affected logic lint, site build and final Go/web Docker build passed.
- [OK] Production browser role fixtures verified native/public access, model deep links, clipboard copying, 390px table scrolling and no page errors. Separate browser using actual production APIs verified 21 models in alphabetical order, exact live cache prices and anonymous native redirects; all 21 live expressions are displayable.
- [OK] Relevant controls reviewed against OWASP Authentication, Session Management and Authorization Cheat Sheets and ASVS 5.0.0 sections 8.2.1, 8.3.1, 7.4.1 and 7.4.2.

### Status

[OK] **Completed**


## Session 9: Refine public model pricing display
<!-- trellis-session: v=2 fp=4262b85b50deb376 -->

**Date**: 2026-12-30
**Task**: Refine public model pricing display
**Branch**: `main`

### Summary

Deployed vendor logos, four-decimal prices and sourced savings; hid group multipliers and the tier/conditions column.

### Main Changes

- Group selector and summary display names only; group-scaled input/output/cache rates still come from New API. Preserved all tiers and units; tiny positive prices retain a nonzero indicator.
- Reused local MIT-licensed LobeHub SVGs through the Astro VendorBadge; console ProviderBadge relies on console-specific theme/icon imports. Added MiniMax artwork from the installed icon package.
- Official USD input/output references include source links and a 2026-12-30 verification date. Unsupported, context/time-conditional and fixed-request comparisons show a dash; cache/batch/additional conditions are excluded.
- Published only the static pricing page, its versioned assets and MiniMax SVG. Backup: /var/backups/aixrelay/pricing-display-20261230T094048Z. Existing hashed assets retained.

### Git Commits

| Hash | Message |
|------|---------|
| `e5fdeed0b` | feat(pricing): refine public rates and hide group multipliers |

### Testing

- [OK] 22 site tests passed, including group changes without visible ratios, four-decimal and nonzero formatting, source-based discounts, missing references and no false 100% savings. Astro check/TypeScript, affected lint and formatting passed; production build passed.
- [OK] Playwright verified local and production assets, then actual production APIs at desktop 1440px and mobile 390px: 21 models and loaded logos, hidden group ratio/tier column, actual rounded rates and savings, search, horizontal table scrolling without document overflow, and zero page errors. Published HTML and SVG match built assets; live pricing configuration and version unchanged after normalizing response order and the first-item version marker.

### Status

[OK] **Completed**


## Session 10: Public pricing seven-language localization
<!-- trellis-session: v=2 fp=9da551a7849d172b -->

**Date**: 2026-12-30
**Task**: Public pricing seven-language localization
**Branch**: `main`

### Summary

Localized the complete public model-pricing page in all seven New API interface languages and deployed the static site.

### Main Changes

- Reused console locale dictionaries and language detection, generated an 80-key site catalog, and translated navigation, footer, model descriptions, filters, units, states and metadata.
- Shared i18nextLng preference supports reload and cross-tab synchronization; independent Astro islands hydrate without language mismatches.
- Deployed all 10 generated HTML pages and hashed assets without deleting existing assets; backup: /var/backups/aixrelay/pricing-i18n-20261230T112558Z/site-dist.

### Git Commits

| Hash | Message |
|------|---------|
| `97759760d` | feat(i18n): localize public pricing in seven languages |

### Testing

- [OK] 25 site tests passed with 195 assertions; web TypeScript, site check/build, affected-file lint/format and git diff checks passed.
- [OK] Local and live production browsers each passed all seven languages at desktop and mobile widths (14 cases), refresh persistence, cross-tab changes and preserved exact model prices, with zero page errors.
- [OK] All 10 deployed HTML files match build hashes; production model-pricing HTML also matches the build.

### Status

[OK] **Completed**


## Session 11: Live homepage selections and MiniMax HY comparisons
<!-- trellis-session: v=2 fp=350399d3ae41e180 -->

**Date**: 2026-12-30
**Task**: Live homepage selections and MiniMax HY comparisons
**Branch**: `main`

### Summary

Updated both homepage entry points to the five requested latest models with live directory prices, and completed independently sourced MiniMax/Tencent official comparisons.

### Main Changes

- Homepage and embedded /stc/ share the Astro pricing script, New API default-group response, pure expression pricing and official reference data; removed stale hardcoded price fallbacks and updated examples/structured data.
- Added MiniMax M3/M3.1 Flash/M4 USD references with exact 512k Standard-tier matching. Added HY4/HY4 Flash CNY references converted at the dated 2026-12-29 rate of 6.6726 CNY/USD, with official HY4 promotion expiry and seven-language higher-than-official labels.
- Deployed 11 generated HTML pages/assets plus the legacy homepage mount; backup: /var/backups/aixrelay/homepage-models-references-20261230T135111Z. Existing hashed assets retained.

### Git Commits

| Hash | Message |
|------|---------|
| `2ee6473ee` | feat(pricing): sync homepage models and complete official comparisons |

### Testing

- [OK] 28 site tests / 233 assertions, site TypeScript/Astro check and build, affected-file lint/format and diff checks passed; all 84 site keys complete across seven languages.
- [OK] Local and production browser checks verified root/embedded homepage rates match the pricing directory at desktop/mobile sizes, MiniMax's four reference rows, HY warnings in seven languages, no document overflow, and zero page errors. Full seven-language pricing refresh/cross-tab checks also passed.
- [OK] Official MiniMax and Tencent sources and dated FX endpoint verified; promotion expiry covered at the exact UTC boundary. Served root, embedded and pricing HTML hashes match the build.

### Status

[OK] **Completed**


## Session 12: Guest pricing access and homepage savings
<!-- trellis-session: v=2 fp=00aec04ef105c3dc -->

**Date**: 2026-12-30
**Task**: Guest pricing access and homepage savings
**Branch**: `main`

### Summary

Removed authentication dependency from guest pricing, replaced sign-in error text in seven languages, added homepage official savings and deployed verified static pages.

### Main Changes

Deployed static pages from c5cdc1633 to the existing Nginx mounts. Copied new hashed assets first and atomically replaced all 11 generated Astro HTML entry points plus the legacy /stc/index.html. Older hashed assets were retained. No gateway rebuild, container restart or database changes.

Rollback backup: /var/backups/aixrelay/public-pricing-guests-20261230T140757Z (site-dist/, legacy-home-index.html, deployment.json). SHA-256 checks matched all deployed HTML/assets; fetched production /, /stc/ and /model-pricing matched the local build exactly.

## Bug Analysis: public prices depended on authentication recovery

### 1. Root Cause Category
- Category: E (implicit assumption), B (cross-layer contract), D (test coverage gap).
- Public /api/pricing already accepted anonymous requests, but the site awaited refresh success before displaying rates. Refresh 403/503 therefore suppressed available public data. The homepage also lacked a savings column.

### 2. Why Earlier Behavior Failed
The previous test contract explicitly expected temporary refresh failures to hide public prices. Fresh-browser happy paths did not exercise a working public pricing API together with failed authentication recovery. Editing only the error text would have retained the data dependency.

### 3. Prevention Mechanisms
| Priority | Mechanism | Action | Status |
| --- | --- | --- | --- |
| P0 | Request separation | Direct anonymous omit-credentials/no-store public fetch; hintless guests skip refresh and authentication locks | Done |
| P0 | Explicit fallback | Failed optional recovery displays public prices with viewer=null, no administrative link | Done |
| P0 | Regression cases | Guest, refresh 401/403/503, malformed account/pricing response, lock rejection, public HTTP/business/JSON failures | Done |
| P1 | Shared computation | Homepage savings use the directory's group-scaled pricing and official reference helper | Done |
| P1 | Spec | Updated shared-domain pricing contracts and error matrix; this repository has no src/templates/markdown/spec mirror | Done |

### 4. Systematic Expansion
Both actual homepage paths (/, /stc/) and /model-pricing were checked. The public directory preserves valid account-specific rates and administrative navigation only after server-confirmed recovery; server route guards remain authoritative. The new homepage column uses the existing directory formatting and savings computation, and its mobile region is labeled and keyboard-scrollable. Existing shared pricing components and pure console billing readers are reused; no replacement component system was added.

### 5. Knowledge Capture
Updated .trellis/spec/backend/quality-guidelines.md and existing pricing regression tests. No unrelated active task was archived.

## Security scope and validation
Applied OWASP Authentication and Session Management Cheat Sheets to the optional session-recovery boundary: the session hint remains an optimization, role/access decisions remain server-controlled, refreshed tokens stay in memory, guest requests omit credentials and Authorization, invalid recovery cannot establish administrative visibility or expose private rates, and no credentials were logged. Existing applicable authorization/session controls are described in the pricing spec (ASVS 5.0.0); this change does not claim whole-application ASVS compliance or change server session expiry, rotation or revocation.

## Verification
- Bun site tests: 31 passed, 271 assertions, no failures.
- Affected-file oxlint and oxfmt checks passed; git diff --check passed.
- site bun run check passed (0 errors/warnings; one pre-existing StatusMonitor async-conversion hint); site bun run build passed (11 generated routes).
- Local and production Playwright: desktop 1440 and mobile 390; root and embedded homepage exact five model rates and official savings; directory rates matched; keyboard scrolling and document overflow checked.
- Local and production Playwright: all seven languages at both widths, metadata, preferences, reload and cross-tab switching; MiniMax tier references and HY negative savings labels preserved.
- Production Playwright used the real public pricing API for six session scenarios: no session (zero refresh requests), forced refresh 401/403/503, refresh network failure and lock rejection. Each scenario showed exact public prices on all three paths with no administrative link or old sign-in error. Forced failures were browser-intercepted only. No browser page exceptions.


### Git Commits

| Hash | Message |
|------|---------|
| `c5cdc1633` | fix(pricing): allow guest viewing and show homepage savings |

### Status

[OK] **Completed**


## Session 13: Fallback rule list and detail drawer
<!-- trellis-session: v=2 fp=ed4b5163fdb7b6ba -->

**Date**: 2026-12-30
**Task**: Fallback rule list and detail drawer
**Branch**: `main`

### Summary

Added searchable fallback rule summaries, rule-scoped detail and topology drawer tabs, preserved drafts and channel serialization, and deployed verified production assets.

### Main Changes

Changed model fallback from expanded inline forms and a page-level graph to a searchable rule table with a rule-scoped side drawer. Global defaults and the JSON editor remain on the page. Closing retains unsaved drafts; existing whole-configuration Save Changes applies updates. Routing/backend/auth/billing code and schemas were not changed.

Reuse: StaticDataTable and Table components provide the list, and Sheet, shared drawer-layout helpers and Tabs provide the drawer. The existing rule fields were moved into FallbackRuleForm instead of duplicated. The existing Canvas/Node topology now takes a single rule plus the global enabled flag and is loaded lazily only inside the topology tab. SettingsPageFormActions portals to the page header, which is inert behind a modal; the drawer uses the same shared Button and drawer footer patterns for its in-modal save action. No new generic table or drawer framework was introduced.

Selection uses stable draft keys, so renaming, filtered rows and JSON reorder do not select another rule. New rule names avoid current draft-name collisions. Channel search, disabled/missing channel preservation, numeric IDs, zero retry budgets and TTFT fields retain their original serialization. Accessible labels were added for the moved fields, including target model/group and retry inputs. Save failures retain the draft and use existing mutation error reporting.

New explanatory copy was added through add-missing-keys.mjs and i18n:sync for all seven locales; the temporary script was restored afterward. Updated the existing fallback spec and focused existing channel-selection test suite. No unrelated active task was archived.

Validation:
- 70 tests passed across five fallback/request-policy suites with --maxWorkers=1. An initial unrestricted test invocation was terminated (exit 143); the bounded retry passed.
- Final focused rule/channel drawer suite and Bun typecheck were rerun after the final accessibility labels.
- Affected-file oxlint and formatting checks, git diff --check and production Rsbuild build passed.
- Docker builds used the existing aixrelay-build-cache builder and linux/amd64; cache mounts and resource limits were retained.
- Browser QA uses intercepted fixture API responses/writes, never changes live fallback rules. It checks whole-row opening, keyboard/focus return, draft retention, named channel search and saved numeric IDs, TTFT preservation, legacy redirect, sidebar order, search/empty results, desktop/mobile width containment, long chips and all seven languages, including the explanation and topology tab. Zero application page or console errors.
- Development-only Router Devtools intercepted a footer click; browser verification then ran against production-built assets without that development overlay. A language QA script initially overwrote its own preference on reload; corrected its init script to preserve explicit choices before completing seven-language checks.

Deployment completed and production-built browser checks passed against https://aixrelay.com with fixture API writes intercepted, including all seven interface languages and desktop/mobile behavior. Actual public /api/status and anonymous /api/pricing returned 200 success, and the status history retained 21 models and 72 buckets.

Final image: aix-newapi:fallback-rule-drawer-20261230, sha256:9aa12b33b7fbf7740503cac169872a4e8bf26b92bca7194dd77d2dbd53f0502d.
Verified PostgreSQL backup, container configuration and routing snapshot: /var/backups/aixrelay/fallback-rule-drawer-20261230T143826Z. Preserved environment, mounts, port binding, networks and restart policy. Existing Bifrost container and routing configuration compared unchanged. Final rollback container: new-api-rollback-fallback-rule-drawer-20261230T143826Z. The original pre-feature container is also retained as new-api-rollback-fallback-rule-drawer-20261230T143551Z, with its backup under the corresponding timestamp.

Both work commits were pushed to origin/main. Local development/preview servers were stopped. No deployment blockers remain.


### Git Commits

| Hash | Message |
|------|---------|
| `77a790e54` | feat(fallback): show rules in a list with detail drawers |
| `782717538` | fix(fallback): label target group and retry inputs |

### Status

[OK] **Completed**
