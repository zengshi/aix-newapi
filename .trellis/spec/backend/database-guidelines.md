# Database Guidelines

Database code uses GORM v2 and must remain compatible with SQLite, MySQL 5.7.8+, and PostgreSQL 9.6+. Primary access is `model.DB`; log storage may use `model.LOG_DB` and a separate configured dialect.

## Queries and transactions

- Prefer GORM methods (`Where`, `First`, `Find`, `Create`, `Updates`, `Delete`) and parameterized predicates. Let GORM generate primary keys.
- Wrap multi-record balance, redemption, subscription, authentication, or settlement changes in `DB.Transaction(func(tx *gorm.DB) error { ... })`, as in `model/redemption.go` and `model/subscription.go`.
- For row locks, call the shared `lockForUpdate(tx)` helper from `model/locking.go`. It emits `FOR UPDATE` only on supported dialects and avoids SQLite syntax errors. Do not use the old `tx.Set("gorm:query_option", "FOR UPDATE")` pattern or duplicate locking clauses at call sites.
- Keep database error handling at the boundary: return the GORM error to the caller and let the controller/API error mapper choose the HTTP response.

## Dialect compatibility

`model/main.go` selects the dialect and initializes reserved-column quoting. If raw SQL is unavoidable, use `commonGroupCol`, `commonKeyCol`, `commonTrueVal`, and `commonFalseVal`, and branch through `common.UsingMainDatabase(...)` or `common.UsingLogDatabase(...)`. PostgreSQL uses double-quoted identifiers; MySQL/SQLite use backticks.

Migrations are centralized in `migrateDB`/`AutoMigrate` in `model/main.go`. SQLite schema changes use `ALTER TABLE ... ADD COLUMN`; do not introduce MySQL-only functions, PostgreSQL-only operators, SQLite-incompatible `ALTER COLUMN`, or JSON-specific column types without a text fallback.

Avoid `gorm:"default:true"` for defaults enforced by application rules because dialect normalization can cause repeated `AutoMigrate` changes. Normalize in constructors, hooks, validators, or service code.

## Examples and mistakes

`model/auth_flow.go`, `model/passkey.go`, and `model/subscription.go` show transaction plus `lockForUpdate` usage. `model/topup_discount.go` still contains a direct locking clause and should not be copied for new code. Tests that create temporary schemas use `db.AutoMigrate(...)` and explicit fixtures (`model/*_test.go`).
