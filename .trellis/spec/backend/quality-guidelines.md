# Backend Quality Guidelines

## Required patterns

- Keep code direct with early returns and named domain concepts; avoid one-caller mechanical helpers and deep nesting.
- Use `common.Marshal`, `common.Unmarshal`, `common.DecodeJson`, and related wrappers for JSON operations.
- Use pointer scalar fields with `omitempty` for optional relay request values so explicit zero/false survives upstream marshaling.
- Bound all user-controlled billing multipliers and use `common.QuotaFromFloat*`, `QuotaRound*`, or `QuotaFromDecimal*`; never cast unbounded quota math directly to `int`.
- Route new provider channels through the relay abstractions and add them to `streamSupportedChannels` when the provider supports stream options.
- Keep `relaykit/` independent; changes there require `cd relaykit && GOWORK=off go build ./...`.

## Forbidden patterns

Do not call `encoding/json` marshal/unmarshal directly in business code, import root-module packages from `relaykit`, use legacy GORM query-option locks, write directly to `PriceData.OtherRatios`, or introduce database-specific SQL without all three supported dialects. Do not add boolean default tags when code already owns the business default.

## Testing

Tests protect user-visible behavior, API contracts, billing/accounting safety, regression paths, and database compatibility. Prefer deterministic table tests with explicit fixtures. New or substantially rewritten Go tests use `require` for setup/fatal assertions and `assert` for non-fatal value checks from `testify`. Avoid coverage-only tests, random fuzz loops, sleeps, timing assertions, and tests that only pin private implementation details. Relevant examples include `common/quota_math_test.go`, `relay/helper/openai_image_request_test.go`, and `model/locking_test.go`.

## Review checklist

Review layer placement and reuse first, then validate error propagation, auth/rate-limit composition, JSON wrapper usage, billing saturation and pre-consume/settle safety, SQL dialect fallbacks, pointer/omitempty semantics, and meaningful tests. Run focused Go tests plus the independent relaykit build when applicable; frontend changes use Bun and the web-specific guidelines.

## Upstream synchronization

The repository tracks the upstream project as the `upstream` remote at `https://github.com/QuantumNous/new-api.git`. Before a planned update, fetch `upstream/main`, create a dated rollback branch, and rebase or merge local commits onto that baseline. Resolve conflicts by retaining upstream fixes while preserving local product behavior; do not reset or force-delete local commits. After synchronization, run the relevant backend, relaykit, and frontend checks, then record the new upstream commit in the task notes.

## Model monitor history grid

### 1. Scope / Trigger

The public Astro site and Go history controller share a fixed-cell history contract. The console retains its configured timeline behavior.

### 2. Signatures

`GET /api/state-monitor/history?hours=24&buckets=72` opts into the grid for `hours=6|24|72|720`. `stateMonitorTimeline(groupID, modelName, endAt, options)` aggregates cached checks without changing database access.

### 3. Contracts

The fixed grid contains 72 contiguous `[start,end)` cells over the exact rolling range, with durations of 5, 20, 60 or 600 minutes. Every model shares one request timestamp. Response metadata includes `hours`, `bucketMinutes` and `bucketCount`; cells include `start`, `end`, `status`, `checks`, `failed` and `slow`. Unknown observations do not count as successful or failed checks. Any slow or mixed successful/failed observations produce `degraded`; all failed checks produce `down`; missing checks produce `unknown`. Current model status remains the latest observation. The success rate weights recorded checks, not cells or elapsed time.

Persisted monitor groups/models must be enabled and match an enabled ability in the same group before public display or probing. Filter the already loaded abilities in memory, retaining stored configuration and history so models can return. Each group's history response sorts model names A–Z, ignoring case with a case-sensitive tie-break. In the site's 30-day view only, unknown cells and their legend marker use light green; they retain their no-data descriptions and zero counts. Shorter ranges retain gray gaps, and current status colors are unchanged.

### 4. Validation & Error Matrix

- Missing `buckets=72` or an unsupported range: preserve the configured legacy timeline and worst-status aggregation.
- No checks in a fixed-grid interval: emit an unknown cell with zero counts.
- Enabled response without `bucketCount=72` or the expected `bucketMinutes`: the site returns its retry/error state instead of showing the wrong resolution during rollout.
- Disabled monitoring: preserve the empty configured-monitor state.
- Retired model or ability enabled only in another group: omit the persisted monitor entry from the public response and probe schedule.

### 5. Good / Base / Bad Cases

Good: 6h yields 72 five-minute cells, including gray gaps. Base: a legacy history request still uses configured bucket minutes. Bad: filling fine-grained cells by repeating hourly results invents observations.

### 6. Tests Required

`controller/state_monitor_test.go` covers all four durations, half-open boundaries, shared model boundaries, absent history, mixed failures, slow responses, legacy status behavior, active model membership and alphabetical ordering. `site/src/components/__tests__/status-monitor.test.mjs` covers the default range, cell count, bilingual interval details, monthly light-green no-data cells, API query and rollout/disabled states. Verify range changes, keyboard selection and all 72 columns at mobile widths in a browser.

### 7. Wrong vs Correct

Wrong: take the last 72 hourly buckets and label them as 6h. Correct: aggregate original cached checks into 72 five-minute intervals at the controller, and request the fixed grid explicitly from the site.
