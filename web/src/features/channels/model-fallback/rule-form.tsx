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
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  createEmptyFallbackTarget,
  parseCsvList,
  type ModelFallbackCondition,
  type ModelFallbackRule,
  type ModelFallbackTarget,
} from '@/features/system-settings/request-policies/model-fallback-form'

import { FallbackChannelSelector } from './channel-selector'
import type { useFallbackChannels } from './use-fallback-channels'

export type FallbackTargetDraft = ModelFallbackTarget & { draftKey: string }
export type FallbackRuleDraft = Omit<ModelFallbackRule, 'targets'> & {
  draftKey: string
  targets: FallbackTargetDraft[]
}

export function FallbackRuleForm(props: {
  rule: FallbackRuleDraft
  channels: ReturnType<typeof useFallbackChannels>
  onChange: (updater: (rule: FallbackRuleDraft) => FallbackRuleDraft) => void
  onRemove: () => void
}) {
  const { t } = useTranslation()
  const rule = props.rule
  const conditions = [
    { value: '', label: t('Any error') },
    { value: 'rate_limit', label: t('Rate limit (429)') },
    { value: 'timeout', label: t('Timeout') },
    { value: 'no_channel', label: t('No available channel') },
    { value: 'context_length', label: t('Context length exceeded') },
  ]
  const updateTarget = (
    targetIndex: number,
    patch: Partial<ModelFallbackTarget>
  ) => {
    props.onChange((current) => ({
      ...current,
      targets: current.targets.map((target, index) =>
        index === targetIndex ? { ...target, ...patch } : target
      ),
    }))
  }
  const moveTarget = (from: number, to: number) => {
    props.onChange((current) => {
      if (to < 0 || to >= current.targets.length) return current
      const targets = [...current.targets]
      const [moved] = targets.splice(from, 1)
      targets.splice(to, 0, moved)
      return { ...current, targets }
    })
  }
  return (
    <div className='border-border bg-muted/10 space-y-4 rounded-xl border p-4'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div className='flex items-center gap-2'>
          <Switch
            aria-label={t('Enabled')}
            checked={rule.enabled}
            onCheckedChange={(checked) =>
              props.onChange((r) => ({
                ...r,
                enabled: checked,
              }))
            }
          />
          <Badge variant={rule.enabled ? 'default' : 'secondary'}>
            {rule.enabled ? t('Enabled') : t('Disabled')}
          </Badge>
          <span className='text-sm font-medium'>{rule.name}</span>
        </div>
        <Button
          type='button'
          variant='ghost'
          size='sm'
          onClick={() => props.onRemove()}
          className='text-destructive hover:text-destructive'
        >
          <Trash2 className='mr-1 size-4' />
          {t('Delete')}
        </Button>
      </div>

      <div className='grid gap-4 md:grid-cols-2'>
        <div className='space-y-1.5'>
          <Label htmlFor={`${rule.draftKey}-name`}>{t('Rule name')}</Label>
          <Input
            id={`${rule.draftKey}-name`}
            value={rule.name}
            onChange={(e) =>
              props.onChange((r) => ({
                ...r,
                name: e.target.value,
              }))
            }
            placeholder='opus-hidden-backup'
          />
        </div>
        <div className='space-y-1.5'>
          <Label htmlFor={`${rule.draftKey}-models`}>
            {t('Match models (comma separated)')}
          </Label>
          <Input
            id={`${rule.draftKey}-models`}
            value={rule.match_models.join(', ')}
            onChange={(e) =>
              props.onChange((r) => ({
                ...r,
                match_models: parseCsvList(e.target.value),
              }))
            }
            placeholder='claude-opus-4-6, claude-opus-*'
          />
        </div>
        <div className='grid grid-cols-2 gap-2'>
          <div className='space-y-1.5'>
            <Label htmlFor={`${rule.draftKey}-priority`}>{t('Priority')}</Label>
            <Input
              type='number'
              id={`${rule.draftKey}-priority`}
              value={rule.priority}
              onChange={(e) =>
                props.onChange((r) => ({
                  ...r,
                  priority: Number(e.target.value) || 0,
                }))
              }
            />
          </div>
          <div className='space-y-1.5'>
            <Label htmlFor={`${rule.draftKey}-groups`}>
              {t('Match groups')}
            </Label>
            <Input
              id={`${rule.draftKey}-groups`}
              value={(rule.match_groups ?? []).join(', ')}
              onChange={(e) =>
                props.onChange((r) => ({
                  ...r,
                  match_groups: parseCsvList(e.target.value),
                }))
              }
              placeholder={t('All groups')}
            />
          </div>
        </div>
      </div>

      <div className='grid gap-3 md:grid-cols-2'>
        <div className='space-y-1.5'>
          <Label htmlFor={`${rule.draftKey}-status`}>
            {t('Trigger HTTP status codes')}
          </Label>
          <Input
            id={`${rule.draftKey}-status`}
            value={rule.trigger.status_codes}
            onChange={(e) =>
              props.onChange((r) => ({
                ...r,
                trigger: {
                  ...r.trigger,
                  status_codes: e.target.value,
                },
              }))
            }
            placeholder='429,500-504,520-529'
          />
        </div>
        <div className='flex flex-wrap items-center gap-4 pt-5'>
          <label className='flex items-center gap-2 text-xs'>
            <Checkbox
              checked={rule.trigger.no_channel}
              onCheckedChange={(checked) =>
                props.onChange((r) => ({
                  ...r,
                  trigger: {
                    ...r.trigger,
                    no_channel: Boolean(checked),
                  },
                }))
              }
            />
            {t('No available channel')}
          </label>
          <label className='flex items-center gap-2 text-xs'>
            <Checkbox
              checked={rule.trigger.timeout}
              onCheckedChange={(checked) =>
                props.onChange((r) => ({
                  ...r,
                  trigger: {
                    ...r.trigger,
                    timeout: Boolean(checked),
                  },
                }))
              }
            />
            {t('Upstream timeout')}
          </label>
          <label className='flex items-center gap-2 text-xs'>
            <Checkbox
              checked={rule.trigger.context_length_exceeded}
              onCheckedChange={(checked) =>
                props.onChange((r) => ({
                  ...r,
                  trigger: {
                    ...r.trigger,
                    context_length_exceeded: Boolean(checked),
                  },
                }))
              }
            />
            {t('Context length exceeded')}
          </label>
        </div>
      </div>

      <div className='space-y-2.5'>
        <div className='flex items-center justify-between'>
          <Label className='text-xs font-semibold tracking-wide uppercase'>
            {t('Ordered fallback targets')}
          </Label>
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={() =>
              props.onChange((r) => ({
                ...r,
                targets: [
                  ...r.targets,
                  {
                    ...createEmptyFallbackTarget(),
                    draftKey: crypto.randomUUID(),
                  },
                ],
              }))
            }
          >
            <Plus className='mr-1 size-3.5' />
            {t('Add target')}
          </Button>
        </div>

        <div className='space-y-2'>
          {rule.targets.map((target, targetIndex) => (
            <div
              key={target.draftKey}
              className='bg-background border-border grid items-start gap-2 rounded-lg border p-3 sm:grid-cols-2'
            >
              <div className='space-y-1'>
                <Label className='text-xs' htmlFor={`${target.draftKey}-model`}>
                  {t('Target model')} #{targetIndex + 1}
                </Label>
                <Input
                  id={`${target.draftKey}-model`}
                  value={target.model}
                  onChange={(e) =>
                    updateTarget(targetIndex, {
                      model: e.target.value,
                    })
                  }
                  placeholder='claude-sonnet-4-6'
                />
              </div>
              <div className='space-y-1'>
                <Label className='text-xs' htmlFor={`${target.draftKey}-group`}>
                  {t('Target group')}
                </Label>
                <Input
                  id={`${target.draftKey}-group`}
                  value={target.group ?? ''}
                  onChange={(e) =>
                    updateTarget(targetIndex, {
                      group: e.target.value,
                    })
                  }
                  placeholder={t('Keep original')}
                />
              </div>
              <div className='min-w-0 space-y-1'>
                <Label
                  className='text-xs'
                  htmlFor={`${target.draftKey}-channels`}
                >
                  {t('Channels')}
                </Label>
                <FallbackChannelSelector
                  id={`${target.draftKey}-channels`}
                  channels={props.channels.data}
                  selected={target.channel_ids ?? []}
                  disabled={props.channels.isPending || props.channels.isError}
                  onChange={(ids) =>
                    updateTarget(targetIndex, {
                      channel_ids: ids,
                    })
                  }
                />
                <p className='text-muted-foreground text-xs'>
                  {t(
                    'Leave empty to use any available channel in the target group.'
                  )}
                </p>
              </div>
              <div className='space-y-1'>
                <Label
                  className='text-xs'
                  htmlFor={`${target.draftKey}-retries`}
                >
                  {t('Retries')}
                </Label>
                <Input
                  id={`${target.draftKey}-retries`}
                  type='number'
                  min={0}
                  max={20}
                  value={target.retry_budget ?? 1}
                  onChange={(e) =>
                    updateTarget(targetIndex, {
                      retry_budget: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                />
              </div>
              <div className='space-y-1'>
                <Label className='text-xs'>{t('Condition')}</Label>
                <Select
                  items={conditions}
                  value={target.condition ?? ''}
                  onValueChange={(value) =>
                    updateTarget(targetIndex, {
                      condition: value as ModelFallbackCondition,
                    })
                  }
                >
                  <SelectTrigger className='w-full' aria-label={t('Condition')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {conditions.map((condition) => (
                      <SelectItem key={condition.value} value={condition.value}>
                        {condition.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className='space-y-1'>
                <Label className='text-xs'>
                  {t('First-token timeout (ms)')}
                </Label>
                <Input
                  type='number'
                  min={0}
                  max={600000}
                  step={1}
                  aria-label={t('First-token timeout (ms)')}
                  value={target.ttft_timeout_ms ?? 0}
                  onChange={(e) =>
                    updateTarget(targetIndex, {
                      ttft_timeout_ms: Number(e.target.value) || 0,
                    })
                  }
                />
                <p className='text-muted-foreground text-xs'>
                  {t('Streaming only; 0 disables the startup timeout')}
                </p>
              </div>
              <div className='flex items-center justify-end gap-1 sm:col-span-2'>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon'
                  disabled={targetIndex === 0}
                  onClick={() => moveTarget(targetIndex, targetIndex - 1)}
                  aria-label={t('Move up')}
                >
                  <ArrowUp className='size-4' />
                </Button>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon'
                  disabled={targetIndex === rule.targets.length - 1}
                  onClick={() => moveTarget(targetIndex, targetIndex + 1)}
                  aria-label={t('Move down')}
                >
                  <ArrowDown className='size-4' />
                </Button>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon'
                  disabled={rule.targets.length <= 1}
                  onClick={() =>
                    props.onChange((r) => ({
                      ...r,
                      targets: r.targets.filter((_, i) => i !== targetIndex),
                    }))
                  }
                  aria-label={t('Remove target')}
                  className='text-destructive hover:text-destructive'
                >
                  <Trash2 className='size-4' />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
