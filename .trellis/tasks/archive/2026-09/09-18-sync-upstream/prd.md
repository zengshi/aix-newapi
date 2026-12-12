# 同步 new-api 最新代码

## Goal

将本地 new-api 分支更新到上游最新版本并保留本地功能，同时建立后续兼容更新的同步基线

## Requirements

- 以 https://github.com/QuantumNous/new-api.git 的 main 为上游最新基线。
- 保留当前分支已有的本地功能、Trellis 配置和项目定制提交。
- 建立同步前回滚引用，并记录上游基线，便于后续增量同步。
- 同步后执行必要的 Go 构建/测试检查，并保持后续修改可通过 rebase 或 merge 兼容上游更新。

## Acceptance Criteria

- [x] 上游最新 main 已获取并集成。
- [x] 本地定制提交未丢失，冲突已记录并处理。
- [x] 关键构建/测试已尝试；当前环境缺少 Go 和已安装的 frontend build 依赖，结果已记录。
- [x] 同步基线和后续更新流程已记录。

## Notes

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.

## Sync record

- Upstream baseline: 32ef6d216f9fa0a2aa182bd8aad9a02daf3767c8 (upstream/main, 2026-09-18).
- Rollback branch: backup-before-upstream-sync-20260918.
- Local branch was rebased onto upstream/main; 13 local commits were replayed.
