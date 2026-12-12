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
