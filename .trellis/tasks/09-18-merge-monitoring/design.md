# 技术设计

## 现状与复用

New API 已有 `UptimePanel`、`/api/uptime/status` 和 `console_setting.uptime_kuma_enabled`。新增能力作为同一状态监控区域中的独立模型监控面板接入，避免替换现有 Uptime Kuma 数据流。设置页复用 `SettingsSwitchField`、设置 section registry、`useUpdateOption` 及已有表格/对话框组件。

## 数据与接口

- 增加监控分组、模型和检查记录的 GORM 模型，使用项目现有迁移入口和数据库抽象。
- 增加监控配置选项（显示开关及检查参数），由后端返回到状态配置接口；开关在服务端也作为数据访问保护条件。
- 增加受认证保护的监控设置 CRUD 接口、状态汇总接口和手动检查接口。状态接口返回分组、模型最新结果、聚合可用率、延迟及时间桶，前端不直接读取数据库。
- 检查执行复用现有任务/后台执行模式，按配置的间隔和超时访问 New API 的聊天接口，记录成功、慢响应和失败；并发、请求间隔和保留策略由服务端限制。

## 前端

- 在 dashboard overview 中新增模型监控面板，沿用 `PanelWrapper`、`ScrollArea`、`Button`、状态徽标和现有响应式网格。
- 面板只在状态配置开关开启时挂载，数据 hook 在关闭时不发请求；刷新、时间范围、状态筛选和错误详情使用 New API 组件。
- 设置页新增监控设置 section，配置表单与分组/模型管理使用既有 settings layout 和表格模式。
- 所有新文案使用 `t('English source key')`；通过 i18n 脚本维护七种 locale，数字和时间格式经过项目 formatter 与 `toIntlLocale`。

## 边界

本任务迁移 s23 的配置能力和检查行为，不自动读取或导入其 SQLite 历史数据，也不迁移 s23 的用量/人员 dashboard。后续若需要历史迁移，可另开兼容导入任务。
