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
