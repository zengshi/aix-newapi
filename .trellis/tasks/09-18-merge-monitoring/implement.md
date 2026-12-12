# 实施计划

1. 读取并遵循 backend/frontend spec、`web/AGENTS.md`、组件复用规范；确认后台任务、迁移、设置 section 和 dashboard 的现有入口。
2. 设计并实现监控配置、分组、模型、检查记录模型及跨 SQLite/MySQL/PostgreSQL 的迁移和服务层；补充状态汇总、手动刷新和设置 CRUD 接口。
3. 接入定时检查、超时/慢响应/失败判定、保留策略和开关保护，补充聚焦的后端回归测试。
4. 将模型监控面板接入状态监控，复用 New API 样式和组件；实现关闭开关时不挂载、不请求。
5. 在系统设置中加入显示开关和监控配置管理，补齐七种语言翻译；使用 `bun run i18n:sync` 校验 locale。
6. 运行 gofmt、后端测试、前端 lint/typecheck/build、相关 UI 测试，以及 SQLite/MySQL/PostgreSQL 新库和升级迁移验证。
7. 运行 Trellis quality gate；验证通过后按仓库约定自动 stage、commit、push。
