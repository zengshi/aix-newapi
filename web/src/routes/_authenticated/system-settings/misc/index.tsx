/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { createFileRoute, redirect } from '@tanstack/react-router'

import { MISC_DEFAULT_SECTION } from '@/features/system-settings/misc/section-registry.tsx'

export const Route = createFileRoute('/_authenticated/system-settings/misc/')({
  beforeLoad: () => {
    throw redirect({
      to: '/system-settings/misc/$section',
      params: { section: MISC_DEFAULT_SECTION },
    })
  },
})
