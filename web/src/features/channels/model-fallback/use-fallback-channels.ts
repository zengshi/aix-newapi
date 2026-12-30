/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { useQuery } from '@tanstack/react-query'

import { requireServerSuccess } from '@/lib/server-error-message'

import { getChannels } from '../api'
import type { Channel } from '../types'

export type FallbackChannel = Pick<Channel, 'id' | 'name' | 'group' | 'status'>

async function getFallbackChannels(): Promise<FallbackChannel[]> {
  const channels: FallbackChannel[] = []
  for (let page = 1; ; page++) {
    const response = requireServerSuccess(
      await getChannels({
        p: page,
        page_size: 100,
        tag_mode: false,
        sort_by: 'id',
        sort_order: 'asc',
      })
    )
    if (!response.data) {
      throw new Error('Failed to fetch channels. Please try again later')
    }
    channels.push(
      ...response.data.items.map((channel) => ({
        id: channel.id,
        name: channel.name,
        group: channel.group,
        status: channel.status,
      }))
    )
    if (channels.length >= response.data.total || !response.data.items.length) {
      return channels.sort(
        (a, b) => a.name.localeCompare(b.name) || a.id - b.id
      )
    }
  }
}

export function useFallbackChannels() {
  return useQuery({
    queryKey: ['channels', 'list', 'fallback-options'],
    queryFn: getFallbackChannels,
    staleTime: 60_000,
  })
}
