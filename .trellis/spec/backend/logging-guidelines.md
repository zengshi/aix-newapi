# Logging Guidelines

Application logs use the helpers in `common` and `logger/logger.go`. `logger.LogInfo`, `LogWarn`, `LogError`, and `LogDebug` write a compact line containing level, timestamp, request ID (or `SYSTEM`), and message. Debug output is gated by `common.DebugEnabled`.

## Levels

- Info: lifecycle and normal operational events (`common.SysLog`, `logger.LogInfo`).
- Warn: recoverable anomalies, quota saturation, fallback behavior, and suspicious but handled input (`logger.LogWarn`).
- Error: failed operations requiring investigation (`logger.LogError`, `common.SysError`).
- Debug: diagnostic detail safe to enable temporarily; use `logger.LogDebug` so production stays quiet.

## What to include

Include operation, stable identifiers, provider/model, and request correlation when they help diagnosis. The quota billing path records saturation under `other.admin_info.quota_saturation` and emits a request-correlated warning in `service/log_info_generate.go`.

Never log access tokens, passwords, API keys, authorization headers, raw request bodies, or unnecessary personal data. Do not use `fmt.Println` or a new package-level logger in request code; use the existing helpers so file rotation and request IDs remain consistent. `logger.SetupLogger` writes to stdout/stderr and rotates files under the configured log directory.

## Hidden fallback log visibility

### 1. Scope / Trigger

A model fallback request may produce several internal relay errors before its terminal result. Keep diagnostic evidence available to administrators while user log APIs expose only the terminal consume/error row.

### 2. Signatures

`ModelFallbackPlan.Running` is true only around `runRelayWithFallback`. `RecordRelayErrorLog` writes `other.admin_info.fallback_attempt=true` during that interval. `userVisibleRelayLogs(*gorm.DB)` is shared by `GetUserLogs`, `StreamUserLogs`, and `GetLogByTokenId`.

### 3. Contracts

Apply visibility predicates before counts, pagination, and export. Preserve all database rows for `GetAllLogs` and administrator export. Strip admin metadata through existing viewer formatting. For legacy recovered attempts, hide errors only when the same `(user_id, request_id)` has a consume row containing `model_fallback`; never correlate different users or empty request IDs. After fallback stops with an error, clear `Running` and write exactly one terminal error using the error returned to the client. Errors before fallback starts remain visible.

### 4. Validation & Error Matrix

- Primary fails and backup succeeds: user sees one consume row; admin sees the failed attempt and consume row.
- All targets fail: user sees one terminal error; admin sees each recorded attempt and the terminal error.
- Attempt still running: its internal errors remain hidden.
- Plugin ingress stops before fallback: the error remains visible.
- Matching request ID belongs to another user: retain the original error.
- Legacy success exists: hide its recovered errors in list, token history and export.

### 5. Good / Base / Bad Cases

Good: filter the shared backend query so a page's total and exported rows agree. Base: ordinary relay errors keep existing visibility. Bad: hide rows only in React or delete error rows from storage.

### 6. Tests Required

Extend `controller/relay_error_log_test.go` with the SQLite/MySQL/PostgreSQL/ClickHouse matrix covering marker writes, legacy recovery, cross-user collisions, ingress errors, pending attempts, counts, pagination, filters, export, token history and administrator evidence. Exercise recovered and exhausted fallback through a running gateway. The topology preview reuses `Canvas`/`Node`, shows channel names and per-target settings, updates with unsaved edits and stays hidden in JSON mode; cover it in the existing channel-selection tests and desktop/mobile browser verification.

### 7. Wrong vs Correct

Wrong: treat the mere presence of a fallback plan as an internal attempt, hiding plugin rejections before execution. Correct: mark errors only while the plan is running, and record its terminal error after leaving that interval. Topology detail rows use semantic field keys so identical model and match-pattern text cannot produce duplicate React keys.
