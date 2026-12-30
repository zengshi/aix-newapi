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
import { Code2, ListChecks, Plus, ShieldCheck } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { FallbackRuleDrawer } from '@/features/channels/model-fallback/rule-drawer'
import type { FallbackRuleDraft } from '@/features/channels/model-fallback/rule-form'
import { FallbackRuleList } from '@/features/channels/model-fallback/rule-list'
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
  type ModelFallbackFormState,
  parseModelFallbackOptions,
  serializeModelFallbackOptions,
  validateModelFallbackState,
} from './model-fallback-form'
import { useSavePolicy } from './use-save-policy'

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
  const initialState = useMemo(
    () => parseModelFallbackOptions(props.config.options),
    [props.config.options]
  )

  const [state, setState] = useState(() => createFallbackDraft(initialState))
  const [selectedRuleKey, setSelectedRuleKey] = useState<string | null>(null)
  const drawerTrigger = useRef<HTMLButtonElement | null>(null)
  const selectedRuleIndex = state.rules.findIndex(
    (rule) => rule.draftKey === selectedRuleKey
  )
  const selectedRule = state.rules[selectedRuleIndex] ?? null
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

  const addRule = (trigger: HTMLButtonElement) => {
    const existingNames = new Set(state.rules.map((rule) => rule.name))
    let index = state.rules.length + 1
    while (existingNames.has(`fallback-rule-${index}`)) index++
    const rule = createFallbackDraft({
      ...state,
      rules: [createEmptyFallbackRule(index)],
    }).rules[0]
    setState((previous) => ({ ...previous, rules: [...previous.rules, rule] }))
    drawerTrigger.current = trigger
    setSelectedRuleKey(rule.draftKey)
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
    setSelectedRuleKey(null)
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
    try {
      await mutation.mutateAsync(options)
    } catch {
      // The mutation reports the error; preserve the current rule draft for retry.
    }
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

      {props.channels.isError && !selectedRule && (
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
                <Button
                  type='button'
                  size='sm'
                  onClick={(event) => addRule(event.currentTarget)}
                >
                  <Plus className='mr-1.5 size-4' />
                  {t('Add fallback rule')}
                </Button>
              )}
            </div>
          </div>

          {jsonMode && (
            <div className='space-y-2'>
              <Textarea
                aria-label={t('JSON editor')}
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
            <EmptyState
              className='min-h-40'
              bordered
              description={t(
                'No hidden fallback rules configured yet. Add a rule to define ordered backup models for critical endpoints.'
              )}
            />
          )}
          {!jsonMode && state.rules.length > 0 && (
            <FallbackRuleList
              rules={state.rules}
              onOpen={(key, trigger) => {
                drawerTrigger.current = trigger
                setSelectedRuleKey(key)
              }}
            />
          )}
        </div>
      </SettingsCard>

      <FallbackRuleDrawer
        rule={selectedRule}
        enabled={state.enabled}
        channels={props.channels}
        returnFocus={drawerTrigger}
        isDirty={isDirty}
        isSaving={mutation.isPending}
        onClose={() => setSelectedRuleKey(null)}
        onChange={(updater) => updateRule(selectedRuleIndex, updater)}
        onRemove={() => {
          removeRule(selectedRuleIndex)
          setSelectedRuleKey(null)
        }}
        onSave={() => void handleSave()}
      />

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
