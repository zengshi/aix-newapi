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

Persisted monitor groups/models must be enabled and match an enabled ability in the same group before public display or probing. Filter the already loaded abilities in memory, retaining stored configuration and history so models can return. Each group's history response sorts model names A–Z, ignoring case with a case-sensitive tie-break. In every site history range, unknown cells and their legend marker use solid green; they retain their no-data descriptions and zero counts. Current status colors are unchanged.

### 4. Validation & Error Matrix

- Missing `buckets=72` or an unsupported range: preserve the configured legacy timeline and worst-status aggregation.
- No checks in a fixed-grid interval: emit an unknown cell with zero counts.
- Enabled response without `bucketCount=72` or the expected `bucketMinutes`: the site returns its retry/error state instead of showing the wrong resolution during rollout.
- Disabled monitoring: preserve the empty configured-monitor state.
- Retired model or ability enabled only in another group: omit the persisted monitor entry from the public response and probe schedule.

### 5. Good / Base / Bad Cases

Good: 6h yields 72 five-minute cells, including green no-data cells with zero counts. Base: a legacy history request still uses configured bucket minutes. Bad: filling fine-grained cells by repeating hourly results invents observations.

### 6. Tests Required

`controller/state_monitor_test.go` covers all four durations, half-open boundaries, shared model boundaries, absent history, mixed failures, slow responses, legacy status behavior, active model membership and alphabetical ordering. `site/src/components/__tests__/status-monitor.test.mjs` covers the default range, cell count, bilingual interval details, green no-data cells, API query and rollout/disabled states. Verify range changes, keyboard selection and all 72 columns at mobile widths in a browser.

### 7. Wrong vs Correct

Wrong: take the last 72 hourly buckets and label them as 6h. Correct: aggregate original cached checks into 72 five-minute intervals at the controller, and request the fixed grid explicitly from the site.

## Model fallback stream startup

### 1. Scope / Trigger

Fallback targets can bound streaming startup independently of generation time. The deadline is enforced by the shared outbound HTTP request path before a successful SSE response reaches an adaptor.

### 2. Signatures

`ModelFallbackTarget.ttft_timeout_ms` is an optional integer persisted inside `model_fallback_setting.rules`. It flows through `ResolvedFallbackTarget.TTFTTimeoutMs` to `relay/channel/doFallbackStreamRequest` and the fallback management form.

### 3. Contracts

Values are 0–600000 milliseconds; absent/zero disables the explicit startup deadline. The deadline includes response headers and waits past comments, empty assistant-role deltas and Responses startup metadata. Text, reasoning, tool calls, usage and finish events release the buffered bytes unchanged and stop the timer. SSE multiline data is joined for classification. Buffering is limited to 4 MiB and retains the configured stream read-idle timeout. Only the current upstream context is canceled; the client context remains usable by the next target. Suppress downstream keepalive until startup completes. Non-streaming requests and requests without a fallback plan retain their existing request path.

`/channels/model-fallback` is the super-administrator management page immediately after Channels in the main sidebar; the old `/system-settings/request-policies/model-fallback` URL redirects there. Reuse `SettingsPageFrame` and `MultiSelect`. Fetch all channel-list pages, show/search names, retain disabled or unavailable selected IDs, and save numeric `channel_ids`. Empty selection omits `channel_ids` and restores unrestricted routing within the target group. Failed channel loading disables selectors and offers retry without clearing selections. Draft keys remain stable during edits/reordering and never enter saved rules. The shared multiselect maps values to labels with `itemToStringLabel`, so searching names works when values are numeric ID strings.

### 4. Validation & Error Matrix

- Negative or >600000: reject the policy; the frontend also rejects fractional values.
- Header/startup deadline or read-idle timeout: return an error wrapping `context.DeadlineExceeded` without committing client output.
- HTTP-200 SSE error before output, startup EOF without output, or excessive preamble: fail the current attempt so configured fallback triggers can run.
- Client cancellation: preserve cancellation and stop fallback.
- Output already committed: preserve existing no-fallback behavior.

### 5. Good / Base / Bad Cases

Good: a primary sends only an empty assistant role, times out after 5000 ms, then a pinned backup succeeds. Base: zero omits the TTFT deadline while ordinary transport/read-idle limits remain. Bad: canceling the parent request prevents all backups from running.

### 6. Tests Required

`relay/channel/api_request_test.go` covers header/body/comment/role/Responses timeouts, zero-TTFT read-idle expiry, startup errors and multiline errors, cancellation, output kinds, exact byte replay and generation beyond the startup deadline. Use fake time for unit tests. Extend existing fallback-plan and setting/form tests to verify target-specific values survive resolution and serialization. Gateway integration must cover ordered HTTP/error-stream fallback, real 5s/10s deadlines, alias masking, client cancellation and no switching after output.

`web/src/features/channels/model-fallback/__tests__/channel-selection.test.tsx` verifies paginated name search, numeric saved IDs, preserved TTFT/disabled/missing selections, empty selection, keyboard access, load failure/retry and stable edit focus. Policy/sidebar tests cover legacy redirects, menu order and shared channel visibility. Verify desktop/mobile layouts and long names in a browser.

### 7. Wrong vs Correct

Wrong: count HTTP headers or an empty assistant role as the first token, or write keepalive bytes before choosing a usable provider. Correct: hold startup until output or a startup error is known, then replay the original bytes.

For same-model provider chains, pin channel IDs and use zero cooldown: the current target breaker is keyed by model and group, so positive cooldown can suppress every provider together. Concrete-model migrations must add matching rules when additional models are exposed. Preserve disabled groups and provider-local aliases; importing an unreferenced provider does not enable it in a live chain.

## Shared-domain pricing navigation

### 1. Scope / Trigger

The production split deployment serves the Astro pricing directory at `/pricing` and `/pricing/`, while the Go console still registers a React route with that URL. Internal SPA navigation must not render a different directory from a direct request or refresh.

### 2. Signatures

`useTopNavLinks()` marks the pricing entry `external: true, newTab: false`; shared navigation components render its existing same-tab anchor path. Other console links to the pricing directory use TanStack Router's `reloadDocument`; the model details back action sets `reloadDocument: true` on `navigate`.

### 3. Contracts

The top navigation, homepage calls to action, overview quick actions, vendor directory links and model-details back action load `/pricing` as a document. Keep model-specific `/pricing/$modelId` pages and administrator model-price settings available. Both site and console obtain prices from the existing `/api/pricing`; navigation changes do not alter billing or database state. Preserve existing source attribution and pricing access flags.

### 4. Validation / Error Matrix

- Console pricing click: one document request in the current tab.
- Browser refresh: the same public directory title and content.
- Authenticated or anonymous navigation configuration: preserve `requiresAuth` while using the document target.
- Model detail link: retain its existing detail URL; returning to the directory uses a document request.

### 5. Good / Base / Bad Cases

Good: a header click and a pasted `/pricing` URL both render the Astro directory. Base: a console-only deployment still serves the registered React directory on a document request. Bad: SPA navigation intercepts the shared path and displays a second directory until refresh.

### 6. Tests Required

`web/src/hooks/__tests__/top-nav-navigation.test.tsx` verifies the document target and current-tab behavior with both user states. Run the existing overview and pricing suites, frontend typecheck and affected-file lint. Browser verification observes an actual navigation request, the canonical document after refresh, and unchanged model detail routes.

### 7. Wrong vs Correct

Wrong: add another pricing route or duplicate the public pricing data. Correct: reuse the existing shared navigation and TanStack document-navigation capabilities at directory links.
