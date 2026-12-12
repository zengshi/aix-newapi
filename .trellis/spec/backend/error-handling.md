# Error Handling

Errors travel upward as Go `error` values until an HTTP boundary maps them to the API contract. Preserve the original cause with context when useful; do not silently continue after a failed database, quota, JSON, or upstream operation.

## HTTP boundaries

Gin handlers commonly return a structured API error through `common.ApiError(c, err)` (see `controller/channel-test.go`). Auth middleware uses `AbortWithStatusJSON` with stable `code` and translated `message` fields (`middleware/auth.go`). OpenAI-compatible endpoints may return a `types.OpenAIError` object with HTTP 200 to preserve the upstream protocol (`controller/billing.go`). Follow the contract of the endpoint being changed.

Validate request data before calling services and return a client error for invalid input. Map authentication/authorization failures to the existing middleware codes; do not expose SQL, provider credentials, or internal stack details to clients.

## Domain errors

Use shared error constructors and codes in `types` (for example `types.NewError`, `types.NewOpenAIError`) so relay/controller layers can select status and protocol consistently. A service/model function should return the error rather than writing an HTTP response or logging the same error repeatedly.

## Logging and cleanup

Log unexpected internal or upstream failures with `common.SysError`/`logger.LogError`, including request context where available. Return immediately after writing a response or aborting a Gin context. Transactions must return the error from the callback so GORM rolls back.

Common mistakes are swallowing a second model error by overwriting `err`, sending a success response after `AbortWithStatusJSON`, and directly serializing `err.Error()` into a dashboard response without a stable code or translation.
