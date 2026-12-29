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
import type { TFunction } from 'i18next'

import { parseHttpStatusCodeRules } from '@/lib/http-status-code-rules'

export type ModelFallbackCondition =
  | ''
  | 'context_length'
  | 'rate_limit'
  | 'timeout'
  | 'no_channel'

export interface ModelFallbackTrigger {
  no_channel: boolean
  status_codes: string
  timeout: boolean
  context_length_exceeded: boolean
}

export interface ModelFallbackTarget {
  model: string
  group?: string
  channel_ids?: number[]
  retry_budget?: number
  ttft_timeout_ms?: number
  condition?: ModelFallbackCondition
}

export interface ModelFallbackRule {
  name: string
  enabled: boolean
  match_models: string[]
  match_groups?: string[]
  priority: number
  mask_response_model?: boolean
  cooldown_seconds?: number
  failure_threshold?: number
  trigger: ModelFallbackTrigger
  targets: ModelFallbackTarget[]
}

export interface ModelFallbackFormState {
  enabled: boolean
  default_mask_response_model: boolean
  default_cooldown_seconds: number
  default_failure_threshold: number
  rules: ModelFallbackRule[]
}

export const DEFAULT_FALLBACK_STATUS_CODES = '429,500-504,520-529'

export function createEmptyFallbackTarget(): ModelFallbackTarget {
  return {
    model: '',
    group: '',
    channel_ids: [],
    retry_budget: 1,
    condition: '',
  }
}

export function createEmptyFallbackRule(index: number): ModelFallbackRule {
  return {
    name: `fallback-rule-${index}`,
    enabled: true,
    match_models: [],
    match_groups: [],
    priority: 10,
    mask_response_model: true,
    cooldown_seconds: 0,
    failure_threshold: 0,
    trigger: {
      no_channel: true,
      status_codes: DEFAULT_FALLBACK_STATUS_CODES,
      timeout: true,
      context_length_exceeded: false,
    },
    targets: [createEmptyFallbackTarget()],
  }
}

function normalizeTarget(
  raw: Partial<ModelFallbackTarget>
): ModelFallbackTarget {
  return {
    model: typeof raw.model === 'string' ? raw.model : '',
    group: typeof raw.group === 'string' ? raw.group : '',
    channel_ids: Array.isArray(raw.channel_ids)
      ? raw.channel_ids.filter(
          (id): id is number => typeof id === 'number' && id > 0
        )
      : [],
    retry_budget:
      typeof raw.retry_budget === 'number' && Number.isFinite(raw.retry_budget)
        ? raw.retry_budget
        : undefined,
    ttft_timeout_ms:
      typeof raw.ttft_timeout_ms === 'number' &&
      Number.isFinite(raw.ttft_timeout_ms)
        ? raw.ttft_timeout_ms
        : undefined,
    condition: (raw.condition ?? '') as ModelFallbackCondition,
  }
}

function normalizeRule(
  raw: Partial<ModelFallbackRule>,
  index: number
): ModelFallbackRule {
  const trigger = raw.trigger ?? ({} as Partial<ModelFallbackTrigger>)
  return {
    name:
      typeof raw.name === 'string' ? raw.name : `fallback-rule-${index + 1}`,
    enabled: raw.enabled !== false,
    match_models: Array.isArray(raw.match_models)
      ? raw.match_models.filter(
          (item): item is string => typeof item === 'string'
        )
      : [],
    match_groups: Array.isArray(raw.match_groups)
      ? raw.match_groups.filter(
          (item): item is string => typeof item === 'string'
        )
      : [],
    priority:
      typeof raw.priority === 'number' && Number.isFinite(raw.priority)
        ? raw.priority
        : 0,
    mask_response_model:
      typeof raw.mask_response_model === 'boolean'
        ? raw.mask_response_model
        : undefined,
    cooldown_seconds:
      typeof raw.cooldown_seconds === 'number' &&
      Number.isFinite(raw.cooldown_seconds)
        ? raw.cooldown_seconds
        : 0,
    failure_threshold:
      typeof raw.failure_threshold === 'number' &&
      Number.isFinite(raw.failure_threshold)
        ? raw.failure_threshold
        : 0,
    trigger: {
      no_channel: trigger.no_channel !== false,
      status_codes:
        typeof trigger.status_codes === 'string' &&
        trigger.status_codes.trim() !== ''
          ? trigger.status_codes
          : DEFAULT_FALLBACK_STATUS_CODES,
      timeout: trigger.timeout !== false,
      context_length_exceeded: Boolean(trigger.context_length_exceeded),
    },
    targets:
      Array.isArray(raw.targets) && raw.targets.length > 0
        ? raw.targets.map((item) => normalizeTarget(item))
        : [createEmptyFallbackTarget()],
  }
}

export function parseModelFallbackOptions(
  options: Record<string, string>
): ModelFallbackFormState {
  let parsedRules: ModelFallbackRule[] = []
  try {
    const raw = JSON.parse(
      options['model_fallback_setting.rules'] || '[]'
    ) as unknown
    if (Array.isArray(raw)) {
      parsedRules = raw.map((item, idx) =>
        normalizeRule(
          typeof item === 'object' && item !== null
            ? (item as Partial<ModelFallbackRule>)
            : {},
          idx
        )
      )
    }
  } catch {
    parsedRules = []
  }

  const cooldown = Number(
    options['model_fallback_setting.default_cooldown_seconds']
  )
  const threshold = Number(
    options['model_fallback_setting.default_failure_threshold']
  )

  return {
    enabled: options['model_fallback_setting.enabled'] === 'true',
    default_mask_response_model:
      options['model_fallback_setting.default_mask_response_model'] !== 'false',
    default_cooldown_seconds:
      Number.isFinite(cooldown) && cooldown >= 0 ? cooldown : 30,
    default_failure_threshold:
      Number.isFinite(threshold) && threshold >= 0 ? threshold : 3,
    rules: parsedRules,
  }
}

export function cleanRulesForPayload(
  rules: ModelFallbackRule[]
): ModelFallbackRule[] {
  return rules.map((rule) => ({
    name: rule.name.trim(),
    enabled: rule.enabled,
    match_models: rule.match_models.map((m) => m.trim()).filter(Boolean),
    ...(rule.match_groups &&
    rule.match_groups.filter((g) => g.trim()).length > 0
      ? { match_groups: rule.match_groups.map((g) => g.trim()).filter(Boolean) }
      : {}),
    priority: Number.isFinite(rule.priority) ? Math.trunc(rule.priority) : 0,
    ...(typeof rule.mask_response_model === 'boolean'
      ? { mask_response_model: rule.mask_response_model }
      : {}),
    ...(rule.cooldown_seconds && rule.cooldown_seconds > 0
      ? { cooldown_seconds: Math.trunc(rule.cooldown_seconds) }
      : {}),
    ...(rule.failure_threshold && rule.failure_threshold > 0
      ? { failure_threshold: Math.trunc(rule.failure_threshold) }
      : {}),
    trigger: {
      no_channel: rule.trigger.no_channel,
      status_codes:
        rule.trigger.status_codes.trim() || DEFAULT_FALLBACK_STATUS_CODES,
      timeout: rule.trigger.timeout,
      context_length_exceeded: rule.trigger.context_length_exceeded,
    },
    targets: rule.targets.map((target) => ({
      model: target.model.trim(),
      ...(target.group?.trim() ? { group: target.group.trim() } : {}),
      ...(target.channel_ids && target.channel_ids.length > 0
        ? { channel_ids: target.channel_ids }
        : {}),
      ...(typeof target.retry_budget === 'number' &&
      Number.isFinite(target.retry_budget)
        ? { retry_budget: Math.max(0, Math.trunc(target.retry_budget)) }
        : {}),
      ...(typeof target.ttft_timeout_ms === 'number' &&
      Number.isFinite(target.ttft_timeout_ms)
        ? { ttft_timeout_ms: Math.trunc(target.ttft_timeout_ms) }
        : {}),
      ...(target.condition ? { condition: target.condition } : {}),
    })),
  }))
}

export function serializeModelFallbackOptions(
  state: ModelFallbackFormState
): Record<string, string> {
  return {
    'model_fallback_setting.enabled': String(state.enabled),
    'model_fallback_setting.default_mask_response_model': String(
      state.default_mask_response_model
    ),
    'model_fallback_setting.default_cooldown_seconds': String(
      Math.max(0, Math.trunc(state.default_cooldown_seconds || 0))
    ),
    'model_fallback_setting.default_failure_threshold': String(
      Math.max(0, Math.trunc(state.default_failure_threshold || 0))
    ),
    'model_fallback_setting.rules': JSON.stringify(
      cleanRulesForPayload(state.rules)
    ),
  }
}

export function validateModelFallbackState(
  state: ModelFallbackFormState,
  t: TFunction
): string | null {
  const seenNames = new Set<string>()
  for (let i = 0; i < state.rules.length; i++) {
    const rule = state.rules[i]
    const name = rule.name.trim()
    if (!name) {
      return t('Fallback rule name is required')
    }
    if (seenNames.has(name)) {
      return t('Duplicate fallback rule name')
    }
    seenNames.add(name)

    const models = rule.match_models.map((m) => m.trim()).filter(Boolean)
    if (models.length === 0) {
      return t('Each fallback rule must match at least one model')
    }
    const statusText = rule.trigger.status_codes.trim()
    if (statusText && !parseHttpStatusCodeRules(statusText).ok) {
      return t('Invalid status code rules')
    }
    if (rule.targets.length === 0) {
      return t('Each fallback rule must have at least one target model')
    }
    for (const target of rule.targets) {
      if (!target.model.trim()) {
        return t('Every fallback target must specify a model name')
      }
      if (
        target.ttft_timeout_ms !== undefined &&
        (!Number.isInteger(target.ttft_timeout_ms) ||
          target.ttft_timeout_ms < 0 ||
          target.ttft_timeout_ms > 600000)
      ) {
        return t('First-token timeout must be between 0 and 600000 ms')
      }
    }
  }
  return null
}

export function parseCsvList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

export function parseChannelIdCsv(value: string): number[] {
  return value
    .split(',')
    .map((item) => Number(item.trim()))
    .filter((id) => Number.isInteger(id) && id > 0)
}
