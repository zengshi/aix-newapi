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
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { StaticDataTable } from '@/components/data-table'
import { EmptyState } from '@/components/empty-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'

import type { FallbackRuleDraft } from './rule-form'

export function FallbackRuleList(props: {
  rules: FallbackRuleDraft[]
  onOpen: (key: string, trigger: HTMLButtonElement | null) => void
}) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const [search, setSearch] = useState('')
  const keyword = search.trim().toLowerCase()
  const rules = props.rules.filter((rule) =>
    [
      rule.name,
      ...rule.match_models,
      ...(rule.match_groups ?? []),
      ...rule.targets.map((target) => target.model),
    ].some((value) => value.toLowerCase().includes(keyword))
  )
  return (
    <div className='min-w-0 space-y-3'>
      <Input
        aria-label={t('Search rules...')}
        placeholder={t('Search rules...')}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        className='sm:max-w-sm'
      />
      <StaticDataTable
        tableProps={{ 'aria-label': t('Fallback rules') }}
        tableClassName='min-w-[680px]'
      >
        <TableHeader>
          <TableRow>
            <TableHead>{t('Rule name')}</TableHead>
            <TableHead>{t('Status')}</TableHead>
            <TableHead>{t('Priority')}</TableHead>
            <TableHead>{t('Matched models')}</TableHead>
            <TableHead>{t('Match groups')}</TableHead>
            <TableHead className='text-right'>
              {t('Ordered fallback targets')}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rules.map((rule) => (
            <TableRow
              key={rule.draftKey}
              className='cursor-pointer'
              onClick={(event) =>
                props.onOpen(
                  rule.draftKey,
                  event.currentTarget.querySelector('button')
                )
              }
            >
              <TableCell className='max-w-64'>
                <Button
                  type='button'
                  variant='link'
                  className='h-auto max-w-full justify-start p-0 text-left break-all whitespace-normal'
                  aria-haspopup='dialog'
                >
                  {rule.name || t('Add fallback rule')}
                </Button>
              </TableCell>
              <TableCell>
                <Badge variant={rule.enabled ? 'default' : 'secondary'}>
                  {rule.enabled ? t('Enabled') : t('Disabled')}
                </Badge>
              </TableCell>
              <TableCell>{formatNumber(rule.priority, locale)}</TableCell>
              <TableCell className='max-w-72 break-all whitespace-normal'>
                {rule.match_models.join(', ') || '—'}
              </TableCell>
              <TableCell className='max-w-40 break-all whitespace-normal'>
                {rule.match_groups?.join(', ') || t('All groups')}
              </TableCell>
              <TableCell className='text-right'>
                {formatNumber(rule.targets.length, locale)}
              </TableCell>
            </TableRow>
          ))}
          {rules.length === 0 && (
            <TableRow>
              <TableCell colSpan={6}>
                <EmptyState
                  title={t('No matching items')}
                  className='min-h-32'
                />
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </StaticDataTable>
    </div>
  )
}
