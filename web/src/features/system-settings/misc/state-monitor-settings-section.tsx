import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import * as z from 'zod'

import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { api } from '@/lib/api'
import { handleServerError } from '@/lib/handle-server-error'

import {
  SettingsForm,
  SettingsFormGrid,
  SettingsFormGridItem,
  SettingsSwitchField,
} from '../components/settings-form-layout'
import { SettingsPageFormActions } from '../components/settings-page-context'
import { SettingsSection } from '../components/settings-section'
import { useUpdateOption } from '../hooks/use-update-option'
import type { MiscSettings } from '../types'

const schema = z.object({
  state_monitor_enabled: z.boolean(),
  monitor_title: z.string(),
  monitor_icon: z.string(),
  monitor_default_language: z.string(),
  monitor_detect_language_by_ip: z.boolean(),
  monitor_group_name: z.string(),
  monitor_models: z.string(),
  monitor_bucket_minutes: z.coerce.number().int().min(1),
  monitor_max_timeline_buckets: z.coerce.number().int().min(1),
  monitor_base_url: z.string(),
  monitor_api_key: z.string(),
  monitor_interval_ms: z.coerce.number().int().min(1000),
  monitor_timeout_ms: z.coerce.number().int().min(1000),
  monitor_slow_threshold_ms: z.coerce.number().int().min(0),
  monitor_request_stagger_ms: z.coerce.number().int().min(0),
  monitor_retention_days: z.coerce.number().int().min(1),
  monitor_retention_hours: z.coerce.number().int().min(1),
  monitor_chat_path: z.string(),
  monitor_prompt: z.string(),
})

type Values = z.input<typeof schema>
type Props = { defaultValues: Pick<MiscSettings, keyof Values> }
type MonitorConfigGroup = {
  id: number
  name: string
  enabled: boolean
  models: { id: number; name: string; enabled: boolean }[]
}

const fields = [
  'monitor_title',
  'monitor_icon',
  'monitor_default_language',
  'monitor_group_name',
  'monitor_models',
  'monitor_base_url',
  'monitor_api_key',
  'monitor_chat_path',
  'monitor_prompt',
] as const
const numericFields = [
  'monitor_bucket_minutes',
  'monitor_max_timeline_buckets',
  'monitor_interval_ms',
  'monitor_timeout_ms',
  'monitor_slow_threshold_ms',
  'monitor_request_stagger_ms',
  'monitor_retention_days',
  'monitor_retention_hours',
] as const

export function StateMonitorSettingsSection(props: Props) {
  const { t } = useTranslation()
  const updateOption = useUpdateOption()
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: props.defaultValues,
  })
  const [groups, setGroups] = useState<MonitorConfigGroup[]>([])
  useEffect(() => {
    void api
      .get<{ data: MonitorConfigGroup[] }>('/api/state-monitor/config')
      .then((response) => setGroups(response.data.data ?? []))
      .catch(() => {})
  }, [])
  useEffect(() => {
    form.reset(props.defaultValues)
  }, [form, props.defaultValues])

  const onSubmit = async (values: Values) => {
    try {
      for (const [key, value] of Object.entries(values)) {
        if (value !== props.defaultValues[key as keyof Values]) {
          await updateOption.mutateAsync({
            key,
            value: value as string | number | boolean,
          })
        }
      }
      toast.success(t('Setting saved'))
    } catch (error) {
      handleServerError(error, t('Failed to update setting'))
    }
  }

  const updateEnabled = async (
    kind: 'groups' | 'models',
    id: number,
    enabled: boolean
  ) => {
    await api.put(`/api/state-monitor/${kind}/${id}`, { enabled })
    setGroups((current) =>
      current.map((group) =>
        kind === 'groups' && group.id === id
          ? { ...group, enabled }
          : {
              ...group,
              models: group.models.map((model) =>
                kind === 'models' && model.id === id
                  ? { ...model, enabled }
                  : model
              ),
            }
      )
    )
  }
  return (
    <SettingsSection title={t('Status monitor')}>
      <Form {...form}>
        <SettingsForm onSubmit={form.handleSubmit(onSubmit)}>
          <SettingsPageFormActions
            onSave={form.handleSubmit(onSubmit)}
            isSaving={updateOption.isPending}
            saveLabel={t('Save monitoring settings')}
          />
          <FormField
            control={form.control}
            name='state_monitor_enabled'
            render={({ field }) => (
              <SettingsSwitchField
                controlId='state-monitor-enabled'
                checked={field.value}
                onCheckedChange={field.onChange}
                label={t('Show model monitoring')}
                description={t(
                  'Display model availability and latency in the status monitor'
                )}
              />
            )}
          />
          <SettingsFormGrid>
            {fields.map((name) => (
              <SettingsFormGridItem key={name}>
                <FormField
                  control={form.control}
                  name={name}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t(name)}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          value={
                            typeof field.value === 'string'
                              ? field.value
                              : String(field.value ?? '')
                          }
                          type={
                            name === 'monitor_api_key' ? 'password' : 'text'
                          }
                        />
                      </FormControl>
                      <FormDescription>
                        {t('Configure the status monitor')}
                      </FormDescription>
                    </FormItem>
                  )}
                />
              </SettingsFormGridItem>
            ))}
            {numericFields.map((name) => (
              <SettingsFormGridItem key={name}>
                <FormField
                  control={form.control}
                  name={name}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t(name)}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type='number'
                          value={field.value as number}
                          onChange={(event) =>
                            field.onChange(event.target.valueAsNumber)
                          }
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </SettingsFormGridItem>
            ))}
            <FormField
              control={form.control}
              name='monitor_detect_language_by_ip'
              render={({ field }) => (
                <SettingsSwitchField
                  controlId='monitor-detect-language'
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  label={t('monitor_detect_language_by_ip')}
                  description={t('Configure the status monitor')}
                />
              )}
            />
          </SettingsFormGrid>
        </SettingsForm>
      </Form>
      <div className='mt-6 space-y-2 border-t pt-4'>
        <FormLabel>{t('Monitored groups and models')}</FormLabel>
        {groups.map((group) => (
          <div key={group.id} className='rounded-md border p-3'>
            <div className='flex items-center justify-between'>
              <span className='font-medium'>{group.name}</span>
              <Switch
                checked={group.enabled}
                onCheckedChange={(enabled) =>
                  void updateEnabled('groups', group.id, enabled)
                }
              />
            </div>
            {group.models.map((model) => (
              <div
                key={model.id}
                className='text-muted-foreground mt-2 flex items-center justify-between pl-4 text-sm'
              >
                <span>{model.name}</span>
                <Switch
                  checked={model.enabled && group.enabled}
                  disabled={!group.enabled}
                  onCheckedChange={(enabled) =>
                    void updateEnabled('models', model.id, enabled)
                  }
                />
              </div>
            ))}
          </div>
        ))}
      </div>
    </SettingsSection>
  )
}
