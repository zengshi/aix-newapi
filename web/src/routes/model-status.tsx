import { createFileRoute } from '@tanstack/react-router'

import { StateMonitorPage } from '@/features/dashboard/components/overview/state-monitor-page'

export const Route = createFileRoute('/model-status')({
  component: StatePage,
})

function StatePage() {
  return <StateMonitorPage />
}
