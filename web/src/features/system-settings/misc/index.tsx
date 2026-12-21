/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { SettingsPage } from '../components/settings-page'
import type { MiscSettings } from '../types'
import {
  MISC_DEFAULT_SECTION,
  getMiscSectionContent,
  getMiscSectionMeta,
} from './section-registry.tsx'

const defaultMiscSettings: MiscSettings = {
  RedemptionRewardIntervalDays: 30,
  TopUpDiscountCode: '',
  TopUpDiscountRatio: 0.8,
  TopUpDiscountPeriodDays: 30,
  TopUpDiscountMaxUses: 3,
  FirstTopUpDiscountEnabled: false,
  FirstTopUpDiscountRatio: 0.9,
  state_monitor_enabled: true,
  monitor_base_url: '',
  monitor_api_key: '',
  monitor_interval_ms: 180000,
  monitor_timeout_ms: 350000,
  monitor_slow_threshold_ms: 150000,
  monitor_request_stagger_ms: 1000,
  monitor_retention_days: 30,
  monitor_retention_hours: 720,
  monitor_chat_path: '/v1/chat/completions',
  monitor_prompt: 'hi',
  monitor_group_name: 'Default',
  monitor_models: '',
  monitor_title: 'AIHub Status Monitor',
  monitor_icon: '',
  monitor_default_language: 'zh-CN',
  monitor_detect_language_by_ip: true,
  monitor_bucket_minutes: 60,
  monitor_max_timeline_buckets: 720,
}

export function MiscSettingsPage() {
  return (
    <SettingsPage
      routePath='/_authenticated/system-settings/misc/$section'
      defaultSettings={defaultMiscSettings}
      defaultSection={MISC_DEFAULT_SECTION}
      getSectionContent={getMiscSectionContent}
      getSectionMeta={getMiscSectionMeta}
    />
  )
}
