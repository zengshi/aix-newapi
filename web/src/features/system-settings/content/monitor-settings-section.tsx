import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import * as z from 'zod'

import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { handleServerError } from '@/lib/handle-server-error'

import { SettingsForm, SettingsFormGrid, SettingsFormGridItem, SettingsSwitchField } from '../components/settings-form-layout'
import { SettingsPageFormActions } from '../components/settings-page-context'
import { SettingsSection } from '../components/settings-section'
import { useUpdateOption } from '../hooks/use-update-option'

type MonitorSettings = {
  enabled: boolean
  baseUrl: string
  apiKey: string
  intervalMs: number
  timeoutMs: number
  slowThresholdMs: number
  requestStaggerMs: number
  retentionDays: number
  chatPath: string
  prompt: string
}

type MonitorFormInput = z.input<typeof schema>
type Props = { defaultValues: MonitorSettings }

const schema = z.object({
  enabled: z.boolean(),
  baseUrl: z.string(),
  apiKey: z.string(),
  intervalMs: z.coerce.number().int().min(1000),
  timeoutMs: z.coerce.number().int().min(1000),
  slowThresholdMs: z.coerce.number().int().min(0),
  requestStaggerMs: z.coerce.number().int().min(0),
  retentionDays: z.coerce.number().int().min(1),
  chatPath: z.string(),
  prompt: z.string(),
})

const optionKeys: Record<keyof MonitorSettings, string> = {
  enabled: 'state_monitor_enabled',
  baseUrl: 'monitor_base_url',
  apiKey: 'monitor_api_key',
  intervalMs: 'monitor_interval_ms',
  timeoutMs: 'monitor_timeout_ms',
  slowThresholdMs: 'monitor_slow_threshold_ms',
  requestStaggerMs: 'monitor_request_stagger_ms',
  retentionDays: 'monitor_retention_days',
  chatPath: 'monitor_chat_path',
  prompt: 'monitor_prompt',
}

function textLabel(name: 'baseUrl' | 'apiKey' | 'chatPath' | 'prompt', t: (key: string) => string) {
  if (name === 'baseUrl') return t('Monitor base URL')
  if (name === 'apiKey') return t('Monitor API key')
  if (name === 'chatPath') return t('Chat endpoint path')
  return t('Monitor prompt')
}

function numberLabel(name: 'intervalMs' | 'timeoutMs' | 'slowThresholdMs' | 'requestStaggerMs' | 'retentionDays', t: (key: string) => string) {
  if (name === 'intervalMs') return t('Check interval (ms)')
  if (name === 'timeoutMs') return t('Request timeout (ms)')
  if (name === 'slowThresholdMs') return t('Slow response threshold (ms)')
  if (name === 'requestStaggerMs') return t('Request stagger (ms)')
  return t('Retention (days)')
}

export function MonitorSettingsSection(props: Props) {
  const { t } = useTranslation()
  const updateOption = useUpdateOption()
  const form = useForm<MonitorFormInput>({ resolver: zodResolver(schema), defaultValues: props.defaultValues })

  useEffect(() => { form.reset(props.defaultValues) }, [form, props.defaultValues])

  const onSubmit = async (values: MonitorFormInput) => {
    try {
      const updates = Object.entries(values).filter(([key, value]) => value !== props.defaultValues[key as keyof MonitorSettings])
      for (const [key, value] of updates) await updateOption.mutateAsync({ key: optionKeys[key as keyof MonitorSettings], value: value as string | number | boolean })
      toast.success(t('Setting saved'))
    } catch (error) { handleServerError(error, t('Failed to update setting')) }
  }

  return (
    <SettingsSection title={t('Model Monitoring')}>
      <Form {...form}>
        <SettingsForm onSubmit={form.handleSubmit(onSubmit)}>
          <SettingsPageFormActions onSave={form.handleSubmit(onSubmit)} isSaving={updateOption.isPending} saveLabel={t('Save monitoring settings')} />
          <FormField control={form.control} name='enabled' render={({ field }) => <SettingsSwitchField controlId='monitor-enabled' checked={field.value} onCheckedChange={field.onChange} label={t('Show model monitoring')} description={t('Display model availability and latency in the status monitor')} />} />
          <SettingsFormGrid>
            {(['baseUrl', 'apiKey', 'chatPath', 'prompt'] as const).map((name) => (
              <SettingsFormGridItem key={name} span={name === 'prompt' ? 'full' : 'default'}>
                <FormField control={form.control} name={name} render={({ field }) => <FormItem><FormLabel>{textLabel(name, t)}</FormLabel><FormControl><Input {...field} type={name === 'apiKey' ? 'password' : 'text'} /></FormControl><FormDescription>{t(name === 'prompt' ? 'Prompt sent for availability checks' : 'Configure the model monitoring request')}</FormDescription></FormItem>} />
              </SettingsFormGridItem>
            ))}
            {(['intervalMs', 'timeoutMs', 'slowThresholdMs', 'requestStaggerMs', 'retentionDays'] as const).map((name) => (
              <FormField key={name} control={form.control} name={name} render={({ field }) => <FormItem><FormLabel>{numberLabel(name, t)}</FormLabel><FormControl><Input {...field} value={field.value as number} type='number' onChange={(event) => field.onChange(event.target.valueAsNumber)} /></FormControl></FormItem>} />
            ))}
          </SettingsFormGrid>
        </SettingsForm>
      </Form>
    </SettingsSection>
  )
}
