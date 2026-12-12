/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import type { MiscSettings } from '../types'
import { createSectionRegistry } from '../utils/section-registry'
import { RedemptionRewardSection } from './redemption-reward-section'
import { StateMonitorSettingsSection } from './state-monitor-settings-section'

const MISC_SECTIONS = [
  {
    id: 'state-monitor',
    titleKey: 'Status monitor',
    build: (settings: MiscSettings) => <StateMonitorSettingsSection defaultValues={settings} />,
  },
  {
    id: 'redemption-reward',
    titleKey: 'Redemption reward',
    build: (settings: MiscSettings) => (
      <RedemptionRewardSection
        defaultValues={{
          RedemptionRewardIntervalDays: settings.RedemptionRewardIntervalDays,
          TopUpDiscountCode: settings.TopUpDiscountCode,
          TopUpDiscountRatio: settings.TopUpDiscountRatio,
          TopUpDiscountPeriodDays: settings.TopUpDiscountPeriodDays,
          TopUpDiscountMaxUses: settings.TopUpDiscountMaxUses,
          FirstTopUpDiscountEnabled: settings.FirstTopUpDiscountEnabled,
          FirstTopUpDiscountRatio: settings.FirstTopUpDiscountRatio,
        }}
      />
    ),
  },
] as const

export type MiscSectionId = (typeof MISC_SECTIONS)[number]['id']

const miscRegistry = createSectionRegistry<MiscSectionId, MiscSettings>({
  sections: MISC_SECTIONS,
  defaultSection: 'redemption-reward',
  basePath: '/system-settings/misc',
  urlStyle: 'path',
})

export const MISC_SECTION_IDS = miscRegistry.sectionIds
export const MISC_DEFAULT_SECTION = miscRegistry.defaultSection
export const getMiscSectionNavItems = miscRegistry.getSectionNavItems
// These registry selectors intentionally expose React nodes to the section router.
// oxlint-disable-next-line react/only-export-components
export const getMiscSectionContent = miscRegistry.getSectionContent
// oxlint-disable-next-line react/only-export-components
export const getMiscSectionMeta = miscRegistry.getSectionMeta
