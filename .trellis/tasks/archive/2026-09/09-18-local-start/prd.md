# 本地启动测试环境

## Goal

启动本地后端和前端开发环境供用户测试，并记录环境前置条件。

## Requirements

- Docker Compose dev stack is the preferred backend startup path.
- Frontend uses Bun with the repository lockfile; npm was used only as a fallback because the installed Bun could not parse the lockfile.
- Record any environment prerequisite that prevents startup.

## Acceptance Criteria

- [x] Backend available at http://localhost:3000.
- [x] Frontend available at http://localhost:5173.
- [x] Startup blockers and fallback steps are recorded.

## Verification

- Docker Compose built the local backend image and started PostgreSQL, Redis, and new-api-dev.
- GET http://localhost:3000/api/status returned HTTP 200 and success=true.
- Rsbuild dev server was started through Bun directly because the Node 20.11 launcher rejected the repository's Node engine requirement; GET http://localhost:5173/ returned HTTP 200.
