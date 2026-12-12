/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { createFileRoute, redirect } from '@tanstack/react-router'

import { MiscSettingsPage } from '@/features/system-settings/misc'
import {
  MISC_DEFAULT_SECTION,
  MISC_SECTION_IDS,
} from '@/features/system-settings/misc/section-registry.tsx'

export const Route = createFileRoute(
  '/_authenticated/system-settings/misc/$section'
)({
  beforeLoad: ({ params }) => {
    if (!(MISC_SECTION_IDS as unknown as string[]).includes(params.section)) {
      throw redirect({
        to: '/system-settings/misc/$section',
        params: { section: MISC_DEFAULT_SECTION },
      })
    }
  },
  component: MiscSettingsPage,
})
