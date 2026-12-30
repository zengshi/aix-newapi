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
import {
  Handle,
  MarkerType,
  Position,
  type Edge,
  type Node as FlowNode,
  type NodeProps,
} from '@xyflow/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Canvas } from '@/components/ai-elements/canvas'
import {
  Node,
  NodeContent,
  NodeHeader,
  NodeTitle,
} from '@/components/ai-elements/node'
import { EmptyState } from '@/components/empty-state'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { SettingsCard } from '@/features/system-settings/components/settings-card'
import type { ModelFallbackFormState } from '@/features/system-settings/request-policies/model-fallback-form'

import type { FallbackChannel } from './use-fallback-channels'

type TopologyNodeData = {
  title: string
  lines: Record<string, string>
  kind: 'request' | 'target' | 'response'
  disabled: boolean
}
type TopologyFlowNode = FlowNode<TopologyNodeData, 'fallback'>

function TopologyNode(props: NodeProps<TopologyFlowNode>) {
  return (
    <Node
      handles={{
        target: props.data.kind !== 'request',
        source: props.data.kind !== 'response',
      }}
      className={props.data.disabled ? 'w-72 opacity-60' : 'w-72'}
    >
      <NodeHeader>
        <NodeTitle className='break-all'>{props.data.title}</NodeTitle>
      </NodeHeader>
      <NodeContent className='space-y-1 text-xs'>
        {Object.entries(props.data.lines).map(([field, line]) => (
          <p key={field} className='break-words'>
            {line}
          </p>
        ))}
      </NodeContent>
      {props.data.kind === 'target' && (
        <>
          <Handle id='previous' type='target' position={Position.Top} />
          <Handle id='next' type='source' position={Position.Bottom} />
        </>
      )}
    </Node>
  )
}

const nodeTypes = { fallback: TopologyNode }

export function FallbackTopology(props: {
  state: ModelFallbackFormState
  channels: FallbackChannel[] | undefined
}) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState('0')
  const ruleIndex = props.state.rules[Number(selected)] ? Number(selected) : 0
  const rule = props.state.rules[ruleIndex]
  const [previewModels, setPreviewModels] = useState<Record<number, string>>({})
  if (!rule) {
    return (
      <SettingsCard title={t('Routing topology')}>
        <EmptyState title={t('No Data')} />
      </SettingsCard>
    )
  }

  const requestedModel =
    previewModels[ruleIndex] ??
    (rule.match_models.find((model) => !/[*^$]/.test(model)) ||
      rule.targets[0]?.model ||
      '')
  const first = rule.targets[0]
  const firstIsPrimary =
    first?.model.trim().toLowerCase() === requestedModel.trim().toLowerCase() &&
    !first.condition
  const targets = firstIsPrimary ? [first] : [{ model: requestedModel }]
  for (const target of rule.targets.slice(firstIsPrimary ? 1 : 0)) {
    if (!target.model.trim()) {
      continue
    }
    if (
      target.model.trim().toLowerCase() ===
        requestedModel.trim().toLowerCase() &&
      !target.group?.trim() &&
      !target.channel_ids?.length &&
      !target.condition
    ) {
      continue
    }
    targets.push(target)
  }

  const disabled = !props.state.enabled || !rule.enabled
  const channelNames = new Map(
    props.channels?.map((channel) => [channel.id, channel])
  )
  const conditions: Record<string, string> = {
    '': t('Any error'),
    timeout: t('Timeout'),
    rate_limit: t('Rate limit (429)'),
    no_channel: t('No available channel'),
    context_length: t('Context length exceeded'),
  }
  const triggers = [
    rule.trigger.status_codes,
    rule.trigger.timeout && t('Upstream timeout'),
    rule.trigger.no_channel && t('No available channel'),
    rule.trigger.context_length_exceeded && t('Context length exceeded'),
  ]
    .filter(Boolean)
    .join(' · ')
  const nodes: TopologyFlowNode[] = [
    {
      id: 'request',
      type: 'fallback',
      position: { x: 0, y: 0 },
      data: {
        title: t('Requested model'),
        kind: 'request',
        disabled,
        lines: {
          model: requestedModel,
          patterns: rule.match_models.join(', '),
          groups: `${t('Match groups')}: ${rule.match_groups?.join(', ') || t('All groups')}`,
          priority: `${t('Priority')}: ${rule.priority}`,
          triggers,
        },
      },
    },
    {
      id: 'response',
      type: 'fallback',
      position: { x: 830, y: 0 },
      data: {
        title: t('Success'),
        kind: 'response',
        disabled,
        lines: { result: t('Success returns directly to the client') },
      },
    },
  ]
  const edges: Edge[] = []
  for (const [index, target] of targets.entries()) {
    const id = `target-${index}`
    const names = target.channel_ids?.map((channelId) => {
      const channel = channelNames.get(channelId)
      if (!channel) return t('Unavailable channel ({{id}})', { id: channelId })
      return channel.status === 1
        ? channel.name
        : `${channel.name} (${t('Disabled')})`
    })
    nodes.push({
      id,
      type: 'fallback',
      position: { x: 415, y: index * 250 },
      data: {
        title: `${index === 0 ? t('Primary Model') : `${t('Target model')} #${index}`}: ${target.model}`,
        kind: 'target',
        disabled,
        lines: {
          channels: `${t('Channels')}: ${names?.length ? names.join(', ') : t('All channels')}`,
          group: `${t('Target group')}: ${target.group || t('Keep original')}`,
          condition: `${t('Condition')}: ${conditions[target.condition ?? ''] ?? target.condition}`,
          retries: `${t('Retries')}: ${target.retry_budget ?? t('Default')}`,
          timeout: `${t('First-token timeout (ms)')}: ${target.ttft_timeout_ms || t('Disabled')}`,
        },
      },
    })
    edges.push({
      id: `attempt-${index}`,
      source: index === 0 ? 'request' : `target-${index - 1}`,
      target: id,
      sourceHandle: index === 0 ? undefined : 'next',
      targetHandle: index === 0 ? undefined : 'previous',
      type: 'smoothstep',
      markerEnd: { type: MarkerType.ArrowClosed },
      label:
        index === 0
          ? undefined
          : t('Failover when a configured trigger matches'),
      style: { stroke: 'var(--muted-foreground)', strokeDasharray: '5 5' },
      labelStyle: { fill: 'var(--foreground)', fontSize: 11 },
      labelBgStyle: { fill: 'var(--background)' },
    })
    edges.push({
      id: `success-${index}`,
      source: id,
      target: 'response',
      type: 'smoothstep',
      markerEnd: { type: MarkerType.ArrowClosed },
      label: t('Success'),
      style: { stroke: 'var(--primary)' },
      labelStyle: { fill: 'var(--foreground)', fontSize: 11 },
      labelBgStyle: { fill: 'var(--background)' },
    })
  }
  nodes.push({
    id: 'failure',
    type: 'fallback',
    position: { x: 830, y: Math.max(250, (targets.length - 1) * 250) },
    data: {
      title: t('All targets failed'),
      kind: 'response',
      disabled,
      lines: { result: t('Error') },
    },
  })
  edges.push({
    id: 'failure',
    source: `target-${targets.length - 1}`,
    sourceHandle: 'next',
    target: 'failure',
    type: 'smoothstep',
    markerEnd: { type: MarkerType.ArrowClosed },
    label: t('All targets failed'),
    style: { stroke: 'var(--destructive)' },
    labelStyle: { fill: 'var(--foreground)', fontSize: 11 },
    labelBgStyle: { fill: 'var(--background)' },
  })
  const items = props.state.rules.map((item, index) => ({
    value: String(index),
    label: item.name || `#${index + 1}`,
  }))

  return (
    <SettingsCard
      title={t('Routing topology')}
      description={t(
        'Configuration preview. The requested model is tried first; eligible backups follow the configured order.'
      )}
    >
      <div className='flex flex-wrap items-center gap-2 pb-3'>
        <Label htmlFor='topology-rule'>{t('Rule name')}</Label>
        <Select
          items={items}
          value={String(ruleIndex)}
          onValueChange={(value) => {
            if (value !== null) setSelected(value)
          }}
        >
          <SelectTrigger id='topology-rule' className='w-full sm:w-80'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {items.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <Badge variant={disabled ? 'secondary' : 'default'}>
          {disabled ? t('Disabled') : t('Enabled')}
        </Badge>
      </div>
      <div className='space-y-2 pb-3'>
        <Label htmlFor='topology-model'>{t('Requested model')}</Label>
        <Input
          id='topology-model'
          value={requestedModel}
          onChange={(event) =>
            setPreviewModels((previous) => ({
              ...previous,
              [ruleIndex]: event.target.value,
            }))
          }
          className='sm:max-w-80'
        />
        <p className='text-muted-foreground text-xs'>
          {t(
            'This preview assumes the selected rule matches the requested model.'
          )}
        </p>
      </div>
      <div
        role='region'
        aria-label={t('Routing topology')}
        className='h-[540px] min-w-0 overflow-hidden rounded-lg border'
      >
        <Canvas
          key={`${ruleIndex}-${targets.length}`}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          nodesDraggable={false}
          nodesConnectable={false}
          edgesReconnectable={false}
          deleteKeyCode={null}
          panOnDrag
          selectionOnDrag={false}
          minZoom={0.15}
          maxZoom={1.5}
          fitViewOptions={{ padding: 0.15, maxZoom: 0.85 }}
          proOptions={{ hideAttribution: true }}
        />
      </div>
    </SettingsCard>
  )
}
