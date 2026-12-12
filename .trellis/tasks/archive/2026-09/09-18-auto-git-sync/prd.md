# 自动提交并推送 Git

## Goal

配置 Trellis 在每次完成修改后自动提交并推送到当前远端分支

## Requirements

- Trellis lifecycle completion and archive hooks invoke a repository-local sync script.
- The sync script stages all current changes, creates a conventional commit, and pushes HEAD to origin.
- A clean tree is a no-op; commit or push failures are surfaced without hiding the working tree.
- Shared project instructions tell future coding sessions to perform the same sync after validated changes.

## Acceptance Criteria

- [x] Hook configuration is enabled in .trellis/config.yaml.
- [x] The sync script handles clean, commit, and push paths.
- [x] Future agent instructions require automatic commit and push.
- [x] Script syntax and configuration parsing are validated.

## Notes

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
