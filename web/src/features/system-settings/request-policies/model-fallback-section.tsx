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
import {
  ArrowDown,
  ArrowUp,
  Code2,
  ListChecks,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Alert, AlertDescription } from '@/components/ui/alert'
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
import { Textarea } from '@/components/ui/textarea'
import { FallbackChannelSelector } from '@/features/channels/model-fallback/channel-selector'
import { useFallbackChannels } from '@/features/channels/model-fallback/use-fallback-channels'

import { SettingsCard } from '../components/settings-card'
import {
  SettingsFormGrid,
  SettingsSwitchField,
} from '../components/settings-form-layout'
import { SettingsPageFormActions } from '../components/settings-page-context'
import { getPolicyConfig, type PolicyConfig } from './api'
import {
  cleanRulesForPayload,
  createEmptyFallbackRule,
  createEmptyFallbackTarget,
  type ModelFallbackCondition,
  type ModelFallbackFormState,
  type ModelFallbackRule,
  type ModelFallbackTarget,
  parseCsvList,
  parseModelFallbackOptions,
  serializeModelFallbackOptions,
  validateModelFallbackState,
} from './model-fallback-form'
import { useSavePolicy } from './use-save-policy'

const FallbackTopology = lazy(() =>
  import('@/features/channels/model-fallback/topology').then((module) => ({
    default: module.FallbackTopology,
  }))
)

type FallbackTargetDraft = ModelFallbackTarget & { draftKey: string }
type FallbackRuleDraft = Omit<ModelFallbackRule, 'targets'> & {
  draftKey: string
  targets: FallbackTargetDraft[]
}
type FallbackDraft = Omit<ModelFallbackFormState, 'rules'> & {
  rules: FallbackRuleDraft[]
}

function createFallbackDraft(state: ModelFallbackFormState): FallbackDraft {
  return {
    ...state,
    rules: state.rules.map((rule) => ({
      ...rule,
      draftKey: crypto.randomUUID(),
      targets: rule.targets.map((target) => ({
        ...target,
        draftKey: crypto.randomUUID(),
      })),
    })),
  }
}

export function ModelFallbackSection() {
  const { t } = useTranslation()
  const query = useQuery({
    queryKey: ['request-policy'],
    queryFn: getPolicyConfig,
    staleTime: Infinity,
  })
  const channels = useFallbackChannels()
  if (query.isPending) return <LoadingState />
  if (query.isError) {
    return (
      <ErrorState
        title={t('Failed to load settings')}
        onRetry={() => void query.refetch()}
      />
    )
  }
  return (
    <ModelFallbackEditor
      key={JSON.stringify(query.data.options)}
      config={query.data}
      channels={channels}
    />
  )
}

function ModelFallbackEditor(props: {
  config: PolicyConfig
  channels: ReturnType<typeof useFallbackChannels>
}) {
  const { t } = useTranslation()
  const mutation = useSavePolicy()
  const conditions = [
    { value: '', label: t('Any error') },
    { value: 'rate_limit', label: t('Rate limit (429)') },
    { value: 'timeout', label: t('Timeout') },
    { value: 'no_channel', label: t('No available channel') },
    { value: 'context_length', label: t('Context length exceeded') },
  ]
  const initialState = useMemo(
    () => parseModelFallbackOptions(props.config.options),
    [props.config.options]
  )

  const [state, setState] = useState(() => createFallbackDraft(initialState))
  const [jsonMode, setJsonMode] = useState(false)
  const [rawJson, setRawJson] = useState(() =>
    JSON.stringify(cleanRulesForPayload(initialState.rules), null, 2)
  )

  const serializedInitial = useMemo(
    () => JSON.stringify(serializeModelFallbackOptions(initialState)),
    [initialState]
  )
  const serializedCurrent = useMemo(
    () => JSON.stringify(serializeModelFallbackOptions(state)),
    [state]
  )
  const isDirty = serializedCurrent !== serializedInitial

  const updateRule = (
    ruleIndex: number,
    updater: (rule: FallbackRuleDraft) => FallbackRuleDraft
  ) => {
    setState((prev) => ({
      ...prev,
      rules: prev.rules.map((r, i) => (i === ruleIndex ? updater(r) : r)),
    }))
  }

  const removeRule = (ruleIndex: number) => {
    setState((prev) => ({
      ...prev,
      rules: prev.rules.filter((_, i) => i !== ruleIndex),
    }))
  }

  const addRule = () => {
    setState((prev) => ({
      ...prev,
      rules: [
        ...prev.rules,
        ...createFallbackDraft({
          ...prev,
          rules: [createEmptyFallbackRule(prev.rules.length + 1)],
        }).rules,
      ],
    }))
  }

  const moveTarget = (ruleIndex: number, from: number, to: number) => {
    updateRule(ruleIndex, (rule) => {
      if (to < 0 || to >= rule.targets.length) return rule
      const next = [...rule.targets]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return { ...rule, targets: next }
    })
  }

  const updateTarget = (
    ruleIndex: number,
    targetIndex: number,
    patch: Partial<ModelFallbackTarget>
  ) => {
    updateRule(ruleIndex, (rule) => ({
      ...rule,
      targets: rule.targets.map((target, idx) =>
        idx === targetIndex ? { ...target, ...patch } : target
      ),
    }))
  }

  const toggleJsonMode = () => {
    if (!jsonMode) {
      setRawJson(JSON.stringify(cleanRulesForPayload(state.rules), null, 2))
      setJsonMode(true)
      return
    }
    try {
      const parsed = JSON.parse(rawJson) as unknown
      if (!Array.isArray(parsed)) {
        toast.error(t('Rules JSON must be an array'))
        return
      }
      const hydrated = parseModelFallbackOptions({
        ...props.config.options,
        'model_fallback_setting.rules': JSON.stringify(parsed),
      })
      setState((prev) =>
        createFallbackDraft({ ...prev, rules: hydrated.rules })
      )
      setJsonMode(false)
    } catch {
      toast.error(t('Invalid rules JSON format'))
    }
  }

  const handleReset = () => {
    setState(createFallbackDraft(initialState))
    setRawJson(
      JSON.stringify(cleanRulesForPayload(initialState.rules), null, 2)
    )
    setJsonMode(false)
  }

  const handleSave = async () => {
    let nextState = state
    if (jsonMode) {
      try {
        const parsed = JSON.parse(rawJson) as unknown
        if (!Array.isArray(parsed)) {
          toast.error(t('Rules JSON must be an array'))
          return
        }
        const hydrated = parseModelFallbackOptions({
          ...props.config.options,
          'model_fallback_setting.rules': JSON.stringify(parsed),
        })
        nextState = createFallbackDraft({ ...state, rules: hydrated.rules })
        setState(nextState)
      } catch {
        toast.error(t('Invalid rules JSON format'))
        return
      }
    }

    const validationError = validateModelFallbackState(nextState, t)
    if (validationError) {
      toast.error(validationError)
      return
    }

    const options = serializeModelFallbackOptions(nextState)
    await mutation.mutateAsync(options)
  }

  return (
    <div className='space-y-6'>
      <Alert>
        <ShieldCheck className='size-4' />
        <AlertDescription>
          {t(
            'Hidden backend model fallback operates invisibly behind your published model catalog and pricing. User billing always stays on the requested model, and fallback traces are recorded only in admin logs.'
          )}
        </AlertDescription>
      </Alert>

      {props.channels.isError && (
        <ErrorState
          title={t('Failed to fetch channels. Please try again later')}
          onRetry={() => void props.channels.refetch()}
        />
      )}

      <SettingsCard
        title={t('Hidden model fallback')}
        description={t(
          'Automatically reroute failed model requests to backup models or channel pools with per-target retry budgets and cooldown circuit breaking.'
        )}
      >
        <SettingsFormGrid>
          <SettingsSwitchField
            controlId='model-fallback-enabled'
            checked={state.enabled}
            onCheckedChange={(checked) =>
              setState((prev) => ({ ...prev, enabled: checked }))
            }
            label={t('Enable hidden model fallback')}
            description={t(
              'When enabled, failed requests matching a rule below transparently fail over across ordered backup models before returning an error.'
            )}
          />

          <SettingsSwitchField
            controlId='model-fallback-mask-model'
            checked={state.default_mask_response_model}
            onCheckedChange={(checked) =>
              setState((prev) => ({
                ...prev,
                default_mask_response_model: checked,
              }))
            }
            label={t('Mask backup model in client responses')}
            description={t(
              'Rewrite returned model fields in JSON and SSE responses back to the originally requested model so end users remain unaware of backend failover.'
            )}
          />

          <div className='space-y-2'>
            <Label htmlFor='model-fallback-cooldown'>
              {t('Default circuit breaker cooldown (seconds)')}
            </Label>
            <Input
              id='model-fallback-cooldown'
              type='number'
              min={0}
              value={state.default_cooldown_seconds}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  default_cooldown_seconds: Math.max(
                    0,
                    Number(e.target.value) || 0
                  ),
                }))
              }
            />
            <p className='text-muted-foreground text-xs'>
              {t(
                'Temporarily skip a failing target during cooldown and admit a half-open probe after expiry. Set 0 to disable cooldown.'
              )}
            </p>
          </div>

          <div className='space-y-2'>
            <Label htmlFor='model-fallback-threshold'>
              {t('Default failure threshold')}
            </Label>
            <Input
              id='model-fallback-threshold'
              type='number'
              min={1}
              value={state.default_failure_threshold}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  default_failure_threshold: Math.max(
                    1,
                    Number(e.target.value) || 1
                  ),
                }))
              }
            />
            <p className='text-muted-foreground text-xs'>
              {t(
                'Consecutive failures required before opening the short-lived circuit breaker on a target.'
              )}
            </p>
          </div>
        </SettingsFormGrid>
      </SettingsCard>

      {!jsonMode && (
        <Suspense fallback={<LoadingState />}>
          <FallbackTopology state={state} channels={props.channels.data} />
        </Suspense>
      )}

      <SettingsCard
        title={t('Fallback rules')}
        description={t(
          'Higher priority rules match first. Supports exact names, wildcard patterns (e.g. claude-opus-*), and regex (^...$).'
        )}
      >
        <div className='space-y-4'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <div className='text-muted-foreground text-xs'>
              {t('Total rules')}: {state.rules.length}
            </div>
            <div className='flex items-center gap-2'>
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={toggleJsonMode}
              >
                {jsonMode ? (
                  <>
                    <ListChecks className='mr-1.5 size-4' />
                    {t('Visual editor')}
                  </>
                ) : (
                  <>
                    <Code2 className='mr-1.5 size-4' />
                    {t('JSON editor')}
                  </>
                )}
              </Button>
              {!jsonMode && (
                <Button type='button' size='sm' onClick={addRule}>
                  <Plus className='mr-1.5 size-4' />
                  {t('Add fallback rule')}
                </Button>
              )}
            </div>
          </div>

          {jsonMode && (
            <div className='space-y-2'>
              <Textarea
                rows={16}
                className='font-mono text-xs'
                value={rawJson}
                onChange={(e) => setRawJson(e.target.value)}
                placeholder='[]'
              />
              <p className='text-muted-foreground text-xs'>
                {t(
                  'Edit the raw JSON array of ModelFallbackRule objects. Click Save or switch back to Visual editor to validate.'
                )}
              </p>
            </div>
          )}
          {!jsonMode && state.rules.length === 0 && (
            <div className='border-border text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm'>
              {t(
                'No hidden fallback rules configured yet. Add a rule to define ordered backup models for critical endpoints.'
              )}
            </div>
          )}
          {!jsonMode && state.rules.length > 0 && (
            <div className='space-y-4'>
              {state.rules.map((rule, ruleIndex) => (
                <div
                  key={rule.draftKey}
                  className='border-border bg-muted/10 space-y-4 rounded-xl border p-4'
                >
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <div className='flex items-center gap-2'>
                      <Switch
                        checked={rule.enabled}
                        onCheckedChange={(checked) =>
                          updateRule(ruleIndex, (r) => ({
                            ...r,
                            enabled: checked,
                          }))
                        }
                      />
                      <Badge variant={rule.enabled ? 'default' : 'secondary'}>
                        {rule.enabled ? t('Enabled') : t('Disabled')}
                      </Badge>
                      <span className='text-sm font-medium'>
                        {rule.name || `#${ruleIndex + 1}`}
                      </span>
                    </div>
                    <Button
                      type='button'
                      variant='ghost'
                      size='sm'
                      onClick={() => removeRule(ruleIndex)}
                      className='text-destructive hover:text-destructive'
                    >
                      <Trash2 className='mr-1 size-4' />
                      {t('Delete')}
                    </Button>
                  </div>

                  <div className='grid gap-4 md:grid-cols-3'>
                    <div className='space-y-1.5'>
                      <Label htmlFor={`${rule.draftKey}-name`}>
                        {t('Rule name')}
                      </Label>
                      <Input
                        id={`${rule.draftKey}-name`}
                        value={rule.name}
                        onChange={(e) =>
                          updateRule(ruleIndex, (r) => ({
                            ...r,
                            name: e.target.value,
                          }))
                        }
                        placeholder='opus-hidden-backup'
                      />
                    </div>
                    <div className='space-y-1.5'>
                      <Label>{t('Match models (comma separated)')}</Label>
                      <Input
                        value={rule.match_models.join(', ')}
                        onChange={(e) =>
                          updateRule(ruleIndex, (r) => ({
                            ...r,
                            match_models: parseCsvList(e.target.value),
                          }))
                        }
                        placeholder='claude-opus-4-6, claude-opus-*'
                      />
                    </div>
                    <div className='grid grid-cols-2 gap-2'>
                      <div className='space-y-1.5'>
                        <Label>{t('Priority')}</Label>
                        <Input
                          type='number'
                          value={rule.priority}
                          onChange={(e) =>
                            updateRule(ruleIndex, (r) => ({
                              ...r,
                              priority: Number(e.target.value) || 0,
                            }))
                          }
                        />
                      </div>
                      <div className='space-y-1.5'>
                        <Label>{t('Match groups')}</Label>
                        <Input
                          value={(rule.match_groups ?? []).join(', ')}
                          onChange={(e) =>
                            updateRule(ruleIndex, (r) => ({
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
                      <Label>{t('Trigger HTTP status codes')}</Label>
                      <Input
                        value={rule.trigger.status_codes}
                        onChange={(e) =>
                          updateRule(ruleIndex, (r) => ({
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
                            updateRule(ruleIndex, (r) => ({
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
                            updateRule(ruleIndex, (r) => ({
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
                            updateRule(ruleIndex, (r) => ({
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
                          updateRule(ruleIndex, (r) => ({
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
                          className='bg-background border-border grid items-start gap-2 rounded-lg border p-3 md:grid-cols-6 xl:grid-cols-12'
                        >
                          <div className='space-y-1 md:col-span-3'>
                            <Label className='text-xs'>
                              {t('Target model')} #{targetIndex + 1}
                            </Label>
                            <Input
                              value={target.model}
                              onChange={(e) =>
                                updateTarget(ruleIndex, targetIndex, {
                                  model: e.target.value,
                                })
                              }
                              placeholder='claude-sonnet-4-6'
                            />
                          </div>
                          <div className='space-y-1 md:col-span-2'>
                            <Label className='text-xs'>
                              {t('Target group')}
                            </Label>
                            <Input
                              value={target.group ?? ''}
                              onChange={(e) =>
                                updateTarget(ruleIndex, targetIndex, {
                                  group: e.target.value,
                                })
                              }
                              placeholder={t('Keep original')}
                            />
                          </div>
                          <div className='min-w-0 space-y-1 md:col-span-2'>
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
                              disabled={
                                props.channels.isPending ||
                                props.channels.isError
                              }
                              onChange={(ids) =>
                                updateTarget(ruleIndex, targetIndex, {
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
                          <div className='space-y-1 md:col-span-1'>
                            <Label className='text-xs'>{t('Retries')}</Label>
                            <Input
                              type='number'
                              min={0}
                              max={20}
                              value={target.retry_budget ?? 1}
                              onChange={(e) =>
                                updateTarget(ruleIndex, targetIndex, {
                                  retry_budget: Math.max(
                                    0,
                                    Number(e.target.value) || 0
                                  ),
                                })
                              }
                            />
                          </div>
                          <div className='space-y-1 md:col-span-2'>
                            <Label className='text-xs'>{t('Condition')}</Label>
                            <Select
                              items={conditions}
                              value={target.condition ?? ''}
                              onValueChange={(value) =>
                                updateTarget(ruleIndex, targetIndex, {
                                  condition: value as ModelFallbackCondition,
                                })
                              }
                            >
                              <SelectTrigger
                                className='w-full'
                                aria-label={t('Condition')}
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {conditions.map((condition) => (
                                  <SelectItem
                                    key={condition.value}
                                    value={condition.value}
                                  >
                                    {condition.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className='space-y-1 md:col-span-2'>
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
                                updateTarget(ruleIndex, targetIndex, {
                                  ttft_timeout_ms: Number(e.target.value) || 0,
                                })
                              }
                            />
                            <p className='text-muted-foreground text-xs'>
                              {t(
                                'Streaming only; 0 disables the startup timeout'
                              )}
                            </p>
                          </div>
                          <div className='flex items-center justify-end gap-1 md:col-span-6 xl:col-span-12'>
                            <Button
                              type='button'
                              variant='ghost'
                              size='icon'
                              disabled={targetIndex === 0}
                              onClick={() =>
                                moveTarget(
                                  ruleIndex,
                                  targetIndex,
                                  targetIndex - 1
                                )
                              }
                              aria-label={t('Move up')}
                            >
                              <ArrowUp className='size-4' />
                            </Button>
                            <Button
                              type='button'
                              variant='ghost'
                              size='icon'
                              disabled={targetIndex === rule.targets.length - 1}
                              onClick={() =>
                                moveTarget(
                                  ruleIndex,
                                  targetIndex,
                                  targetIndex + 1
                                )
                              }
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
                                updateRule(ruleIndex, (r) => ({
                                  ...r,
                                  targets: r.targets.filter(
                                    (_, i) => i !== targetIndex
                                  ),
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
              ))}
            </div>
          )}
        </div>
      </SettingsCard>

      <SettingsPageFormActions
        isSaving={mutation.isPending}
        isSaveDisabled={!isDirty && !jsonMode}
        isResetDisabled={!isDirty && !jsonMode}
        onReset={handleReset}
        onSave={() => void handleSave()}
      />
    </div>
  )
}
