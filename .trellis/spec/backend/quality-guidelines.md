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

Present fallback rules as a searchable `StaticDataTable` of name, status,
priority, matched models/groups and ordered target count. Clicking a row or
activating its named button opens that rule in the shared `Sheet` side drawer;
use stable draft keys for selection, independently of filtered/JSON array
positions. Keep global defaults and the batch JSON editor on the page. New
rules open directly in the drawer. Close/Escape retains unsaved drafts and
returns focus to the originating button; reset restores persisted settings.
Saving from either the page or drawer uses the existing whole-configuration
validation and mutation. Failed saves preserve drafts for retry. Deletion
removes only the selected draft and takes effect after saving.

The drawer uses the shared side-drawer layout and Tabs for Details and Routing
topology. Reuse the existing rule form and lazy-loaded Canvas/Node graph. Pass
the selected rule and global enabled state directly to `FallbackTopology`;
there is no second rule selector or page-level graph. The topology tab previews
current draft fields, including channel names, conditions, retry budgets and
startup deadlines. Unmount the graph when closing/switching rules. Confine
scrolling to the table and drawer body on mobile and keep footer actions visible.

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

The same suite covers list-only initial rendering, keyboard drawer opening and
focus return, rule-scoped topology, close/reopen draft retention, rule search,
reset, adding/deleting rules, failed save retry and JSON reorder round trips.
Browser verification must exercise whole-row clicks, production-built assets,
mobile drawer/body scrolling, long channel names, tab changes and translated
details/topology labels. Use intercepted fixture API writes for browser QA;
do not modify live fallback rules just to test a presentation change.

### 7. Wrong vs Correct

Wrong: count HTTP headers or an empty assistant role as the first token, or write keepalive bytes before choosing a usable provider. Correct: hold startup until output or a startup error is known, then replay the original bytes.

For same-model provider chains, pin channel IDs and use zero cooldown: the current target breaker is keyed by model and group, so positive cooldown can suppress every provider together. Concrete-model migrations must add matching rules when additional models are exposed. Preserve disabled groups and provider-local aliases; importing an unreferenced provider does not enable it in a live chain.

## Shared-domain pricing and billing display

### 1. Scope / Trigger

The production split deployment serves the public Astro model directory at
`/model-pricing`. New API retains its native `/pricing` and
`/pricing/$modelId` pages for administrators. These are separate destinations,
with the same billing configuration as their source.

### 2. Signatures

- `GET /api/pricing` retains HeaderNavModuleAuth and usable-group filtering.
- `GET /api/pricing/admin` uses DisableCache and AdminAuth, sharing GetPricing.
- Both responses include `quota_per_unit` from common.QuotaPerUnit.
- `getModelPricing(item, quotaPerUnit, groupRatio)` in site/src/lib/pricing.ts
  returns all displayable tiers, cache rates and request multipliers, or null
  when an expression cannot be faithfully represented as unit prices.

### 3. Contracts

Public navigation uses same-tab document links to `/model-pricing`. Admins also
receive the native pricing link; native directory/detail guards redirect other
roles to the Astro page with `reloadDocument: true`, preserving vendor/search
filters and converting model IDs to search values. The native pages request the
admin API with a distinct query key. Log breakdowns continue using the existing
public pricing query. Native guards call resolveAuthentication explicitly, including on hintless cold
loads; root public bootstrap alone may skip session recovery.

`fetchPricing` reads public `/api/pricing` directly with `credentials: 'omit'`,
`cache: 'no-store'` and no Authorization header. Guest viewing needs neither
session refresh nor the console's authentication lock. `fetchViewerPricing`
starts this public request immediately and uses the existing session hint only
to decide whether to attempt optional account recovery. The hint never grants
access or establishes a role. When present, restore the session through
`/api/user/auth/refresh`, under the console's `new-api:auth-refresh` browser lock,
and forward the returned access token only in memory to `/api/pricing`.
Only a valid account bundle and pricing response establish viewer-specific
groups/rates and the administrative link. A failed refresh, invalid response or
unavailable lock falls back to explicitly labeled public rates with `viewer:
null`. It does not persist credentials or prices. The existing refresh-cookie
origin checks, expiry, rotation and revocation behavior remain authoritative.

Reuse the console's billing-expression parser, display readers, cache mode
resolver and TTL constants through their pure modules. Never extract prices with
regex. Expression coefficients are USD per million tokens; legacy ratios use
`model_ratio * 1000000 / quota_per_unit`. Apply the selected group multiplier
exactly once to every rate, preserving explicit zero values. Show all context
or time tiers, fixed-request/image units and conditional request multipliers.
Cache reads without their own coefficient use the input rate; supported long-TTL
writes follow the gateway's fallback multipliers. Unconfigured writes display a
dash, never an invented zero. Small positive prices must remain nonzero in text.

The public page shows current configuration, while historical logs retain the
expression snapshot captured at the time of each call. Actual usage and quota
rounding still determine final charges. The directory does not change billing
configuration, settlement or database state. Group selectors and result summaries
show group names without numeric multipliers; the selected multiplier still
scales every displayed price exactly once. Dollar amounts use four decimal
places, with `<$0.0001` for positive values below that threshold. Hide the tier
and conditions column while retaining every tier's rates and fixed-price units.
Reuse the licensed local vendor SVGs through the site's VendorBadge component;
the console ProviderBadge depends on console theme and icon modules and cannot
be imported directly into the separate Astro application.

Savings references in site/src/lib/official-pricing.ts must be independently
verified official USD input/output prices with a source URL and a visible
verification date. Backend base prices never establish an official reference.
Compare unrounded, group-scaled input/output prices, showing a range when the
discounts differ. Missing references, fixed-request units, context conditions
or time conditions without a matched official schedule display a dash. Only
zero actual prices may advertise 100% savings. Cache, batch and conditional
request multipliers are outside the comparison; state that scope on the page.
Qwen references use its official international-region prices.

MiniMax references use current effective Standard USD prices, including the
permanent M3 discount. Match the M3 input context boundary at 512,000 tokens.
The shared display reader leaves the final ordered `else` with empty conditions;
pass preceding tiers to `getOfficialSavings` / `getOfficialReference` and infer
`len > 512000` only after verifying the preceding `len <= 512000` branch.
Unknown boundaries and unrelated conditional fallbacks retain a dash.
Tencent HY references are published in CNY: use an independently sourced, dated
FX snapshot and disclose its source. HY4's official 50% promotion expires at
2026-12-31T16:00:00Z; switch to catalogue rates at that boundary. Preserve
negative savings and label them as higher than official, rather than inventing
an advertised discount or changing the configured customer rate.

The homepage is rendered from the legacy `site/public/stc/index.html` template,
not the unused React FeaturedModels component. Both `/` and `/stc/` are generated
Astro pages. The live homepage script reads anonymous `fetchPricing` and uses
`getFeaturedPricing` to select the five configured model IDs, then reuses
`getModelPricing`, `formatDollar`, `getOfficialReference` and `getOfficialSavings`.
Its fourth column displays savings with the official source link, using the same
unrounded rates as the directory. Provide a mobile scroll hint and keyboard-
focusable labeled scroll region. Its table represents the available public
default group and never uses hardcoded customer prices. Unavailable models are
hidden; failed/missing or unsupported rates remain dashes. Structured
data and examples must use the current selected model IDs. Deploy the generated
`stc/index.html` to the separate legacy static mount as well as root HTML/assets.

### 4. Validation & Error Matrix

- Missing session hint: read public rates without refresh, cookies or browser locks.
- Session refresh service/transport failure, malformed account response or lock
  rejection: show clearly labeled public prices; omit the administrative link.
- Public API HTTP/business/transport/JSON failure: show the translated retry state,
  without suggesting sign-in is required or inventing a cached/free rate.
- Anonymous or ordinary user at the admin API: reject before invoking pricing.
- Expired/revoked session or disabled administrator: reject through AdminAuth.
- Unknown/nonlinear/task-only pricing: show custom billing instead of a partial
  or zero price; retain existing native administrative pricing tools.
- Disabled/login-required public pricing: retain existing server access flags.
- Mobile viewport: keep the table horizontally scrollable inside its region,
  without overflowing the document; preserve keyboard focus and model copying.

### 5. Good / Base / Bad Cases

Good: `p*.15 + cr*.016 + cc*.2 + c*.47` at group 0.097 calculates input 0.01455,
cache read 0.001552, cache write 0.0194 and output 0.04559 USD/M, displayed as
0.0146, 0.0016, 0.0194 and 0.0456 respectively. Base: a zero
completion or cache coefficient stays zero. Bad: calling an unmultiplied backend
price an official vendor price, or showing only the first context tier.

### 6. Tests Required

site/src/components/__tests__/pricing.test.mjs covers group-scaled cache rates,
TTL fallbacks, explicit zero, scientific notation, all context tiers, conditional
multipliers, unsupported expressions, legacy quota units, request/image units,
small prices, bilingual rows and authenticated/public/error API paths.
Site tests also protect named group choices without multipliers, group changes
updating the actual rates, four-decimal formatting, vendor logos, hidden tier
conditions and independently sourced savings without false 100% claims. Web
navigation tests cover guest/user/admin/root menus and native directory/detail
guards. Homepage cases protect the selected IDs, default group, expression
pricing, official ranges/savings, zero multipliers and absent/unsupported data.
Guest cases assert direct anonymous requests and no authentication lock; stale
session cases cover refresh 401/403/503, malformed refresh/pricing responses and
lock rejection without private rates or administrative visibility. Browser
checks exercise actual logged-out root, embedded homepage and directory pages,
including forced refresh failures and mobile horizontal scrolling. Reference
cases cover MiniMax's 512k boundary, rejecting unmatched conditions, Tencent's
CNY conversion, promotion expiry and seven-language higher-price labels.
router/pricing_test.go exercises the real admin route with each role and
expired/revoked/disabled credentials, no-store headers and quota metadata.

Security references: OWASP ASVS 5.0.0 sections 8.2.1 and 8.3.1 (function-level and
server-side authorization), 7.4.1 and 7.4.2 (expired/revoked/disabled sessions),
plus the Authentication, Session Management and Authorization Cheat Sheets.
These are the relevant controls for this change, not a whole-application ASVS
certification. Browser verification covers direct URLs, filters, native admin
views, exact live cache prices, copying and mobile table scrolling.

### 7. Wrong vs Correct

Wrong: send SPA navigation to a path that Nginx serves as a different Astro
page, or hide only the menu while requesting native data as an ordinary user.
Correct: give the public directory its own URL, perform document navigation
across app boundaries, and use the existing server-validated administrator role
for the native pricing endpoint.

Wrong: require refresh success before displaying publicly available prices, or
remove only the sign-in wording while leaving that dependency. Correct: read
the public endpoint independently and label a public fallback explicitly. The
previous regression combined an implicit authentication assumption with tests
that expected refresh failures to hide prices; a successful public API response
and a failing refresh must be exercised together.

## Public pricing localization

### 1. Scope / Trigger

The complete `/model-pricing` page, including shared navigation/footer, title,
filters, table, cache units, model descriptions and state messages, supports the
same seven interface languages as the console. Other Astro page bodies retain
their existing bilingual fallback until migrated.

### 2. Signatures

`getInitialLang()`, `setSiteLang(language)`, `useSiteLang()` and
`useSiteTranslation(language?)` live in `site/src/lib/i18n.ts`. Reuse
`web/src/i18n/languages.ts` for language choices, detection and Intl conversion.
`bun run i18n:sync` in `site/` generates the minimal site catalog from console
locale files. Site dev/check/build commands verify that generated data is fresh.

### 3. Contracts

Use a separate i18next instance with the console's English source keys and seven
locale files. Add translations through the required web translation script and
run web i18n sync, followed by site i18n sync. Dynamic metadata/navigation keys
belong in `site/src/i18n/keys.json`; literal `t()` calls are discovered with the
TypeScript parser. Do not import the full console runtime or all console locale
data into the Astro bundle. The console LanguageSwitcher requires its auth
store, API client, Base UI and console styles; the site's native labeled select
reuses the language options without coupling these separate applications.

Read `i18nextLng` before legacy `site-lang`, then browser preferences; persist
explicit choices to both keys and synchronize open tabs through storage events.
Chinese legacy/browser tags normalize to zhCN/zhTW. Set the document's BCP-47
language through toIntlLocale, update title/description/Open Graph metadata and
retain valid bilingual fallback attributes for unmigrated Astro markup.

Every independent React island hydrates using the server's default language,
then restores the shared preference. Bind useTranslation to that island's
current state: another island can change the shared instance before hydration.
Language changes retain current filters, group choice and exact calculated
rates. Translate known model descriptions; preserve unknown administrator text
as its fallback and include translated descriptions in model search.

### 4. Validation & Error Matrix

- Missing translation or stale generated catalog: fail site dev/check/build.
- Blocked browser storage: use browser detection and permit in-memory switching.
- Unknown language: use the console's English fallback.
- API loading/error/empty states: translate through the same locale catalog.
- Missing description translation: preserve the supplied text and model ID.

### 5. Good / Base / Bad Cases

Good: a saved zhTW console preference overrides legacy site English and produces
a Traditional Chinese page, including its title and cache labels. Base: old
`site-lang=zh` retains Simplified Chinese. Bad: initializing each island directly
from a globally changed i18next language causes hydration errors.

### 6. Tests Required

Site i18n tests cover seven stored languages, browser aliases, legacy preferences
and blocked storage. The pricing integration hydrates independently scheduled
islands, switches every language and checks full-page text, model descriptions,
metadata, unchanged group rates and cross-tab preference events. Browser checks
cover all seven languages at desktop/mobile widths, refresh persistence, actual
cross-tab switching, errors and document/table overflow without page exceptions.

### 7. Wrong vs Correct

Wrong: hard-code English navigation while translating only table headers, or
keep a second manually maintained set of translations in the site. Correct:
use the console's source dictionaries, a generated subset and reactive hooks
throughout the complete pricing page.
