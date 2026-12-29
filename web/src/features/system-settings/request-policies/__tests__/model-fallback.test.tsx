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
import { describe, expect, it } from 'vitest'

import {
  createEmptyFallbackRule,
  parseChannelIdCsv,
  parseCsvList,
  parseModelFallbackOptions,
  serializeModelFallbackOptions,
  validateModelFallbackState,
} from '../model-fallback-form'

const identityT = ((key: string) => key) as unknown as TFunction

describe('model-fallback-form', () => {
  it('parses defaults cleanly from empty options', () => {
    const state = parseModelFallbackOptions({})
    expect(state.enabled).toBe(false)
    expect(state.default_mask_response_model).toBe(true)
    expect(state.default_cooldown_seconds).toBe(30)
    expect(state.default_failure_threshold).toBe(3)
    expect(state.rules).toEqual([])
  })

  it('round-trips options and rules cleanly', () => {
    const rule = createEmptyFallbackRule(1)
    rule.name = 'opus-backup'
    rule.match_models = ['claude-opus-4-6', 'claude-opus-*']
    rule.targets = [
      {
        model: 'claude-sonnet-4-6',
        group: 'vip',
        channel_ids: [1, 2],
        retry_budget: 1,
        ttft_timeout_ms: 5000,
        condition: '',
      },
      { model: 'gemini-2.5-pro', condition: 'context_length' },
    ]
    const options = serializeModelFallbackOptions({
      enabled: true,
      default_mask_response_model: true,
      default_cooldown_seconds: 45,
      default_failure_threshold: 2,
      rules: [rule],
    })
    expect(options['model_fallback_setting.enabled']).toBe('true')
    const reparsed = parseModelFallbackOptions(options)
    expect(reparsed.enabled).toBe(true)
    expect(reparsed.default_cooldown_seconds).toBe(45)
    expect(reparsed.default_failure_threshold).toBe(2)
    expect(reparsed.rules).toHaveLength(1)
    expect(reparsed.rules[0].name).toBe('opus-backup')
    expect(reparsed.rules[0].targets).toHaveLength(2)
    expect(reparsed.rules[0].targets[0].ttft_timeout_ms).toBe(5000)
    expect(validateModelFallbackState(reparsed, identityT)).toBeNull()
  })

  it('validates invalid states', () => {
    const base = parseModelFallbackOptions({})
    const badRule = createEmptyFallbackRule(1)
    badRule.match_models = []
    expect(
      validateModelFallbackState({ ...base, rules: [badRule] }, identityT)
    ).toBe('Each fallback rule must match at least one model')

    badRule.match_models = ['gpt-5']
    badRule.targets = [{ model: '' }]
    expect(
      validateModelFallbackState({ ...base, rules: [badRule] }, identityT)
    ).toBe('Every fallback target must specify a model name')

    for (const timeout of [-1, 600001, 1.5]) {
      badRule.targets = [{ model: 'gpt-5', ttft_timeout_ms: timeout }]
      expect(
        validateModelFallbackState({ ...base, rules: [badRule] }, identityT)
      ).toBe('First-token timeout must be between 0 and 600000 ms')
    }

    expect(parseCsvList(' a, b , ,c ')).toEqual(['a', 'b', 'c'])
    expect(parseChannelIdCsv('1, 0, -2, abc, 5')).toEqual([1, 5])
  })
})
