# Backend Directory Structure

The repository is a single Go module with a layered HTTP path: `router` registers endpoints, `middleware` applies cross-cutting request policy, `controller` translates HTTP input/output, `service` contains reusable business orchestration, and `model` owns GORM entities and database access.

## Layout

```text
router/       route groups and middleware composition (`api-router.go`, `relay-router.go`)
controller/   Gin handlers and request/response DTO mapping (`billing.go`, `channel-test.go`)
service/      business workflows and log/billing orchestration
model/        GORM models, queries, transactions, migrations (`main.go`, `locking.go`)
middleware/   auth, rate limits, CORS, logging, request guards (`auth.go`)
relay/        provider-neutral relay flow and provider adapters under `relay/channel/`
relaykit/     independently buildable relay types/module
dto/          API request and response structs
types/        shared relay, error, and file-source types
common/       JSON, quota math, crypto, cache, environment, and shared helpers
constant/     API/channel/context constants
setting/      ratio, model, operation, system, and performance settings
oauth/        OAuth provider registration and implementations
logger/       request-aware application logging
```

Add a feature to the narrowest existing layer. Keep route declarations in `router`, HTTP concerns in `controller`, domain operations in `service`, and persistence in `model`; do not make controllers issue ad-hoc SQL or provider adapters mutate user balances directly.

## Conventions

- Files use lowercase names established by the package (for example `api-router.go`, `topup_discount.go`, `log_info_generate.go`).
- Keep provider-specific code below `relay/channel/<provider>/`; shared relay behavior belongs in `relay/common` or `relay/helper`.
- Public HTTP endpoints are grouped by concern in router files and composed with auth/rate-limit middleware before the controller (`router/api-router.go`).
- Use `common.*` wrappers for JSON operations rather than calling `encoding/json` marshal/unmarshal functions in business code (`common/json.go`).

## Examples

- `router/api-router.go` builds `/api` groups and attaches `middleware.UserAuth()` or `middleware.AdminAuth()` before handlers.
- `controller/billing.go` reads request context/model results and serializes the API contract; reusable accounting remains in model/service packages.
- `model/main.go` selects SQLite, MySQL, PostgreSQL, or a log database and runs migrations centrally.
