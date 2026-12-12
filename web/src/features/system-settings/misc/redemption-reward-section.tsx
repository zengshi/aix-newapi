/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, type Resolver } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'

import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'

import { SettingsForm } from '../components/settings-form-layout'
import { SettingsPageFormActions } from '../components/settings-page-context'
import { SettingsSection } from '../components/settings-section'
import { useUpdateOption } from '../hooks/use-update-option'

const schema = z.object({
  RedemptionRewardIntervalDays: z.coerce.number().int().min(1).max(3650),
  TopUpDiscountCode: z.string().max(64),
  TopUpDiscountRatio: z.coerce.number().gt(0).max(1),
  TopUpDiscountPeriodDays: z.coerce.number().int().min(1).max(3650),
  TopUpDiscountMaxUses: z.coerce.number().int().min(1).max(3650),
  FirstTopUpDiscountEnabled: z.boolean(),
  FirstTopUpDiscountRatio: z.coerce.number().gt(0).max(1),
})
type Values = z.infer<typeof schema>

export function RedemptionRewardSection({
  defaultValues,
}: {
  defaultValues: Values
}) {
  const { t } = useTranslation()
  const updateOption = useUpdateOption()
  const form = useForm<Values>({
    resolver: zodResolver(schema) as unknown as Resolver<Values>,
    defaultValues,
  })
  const { isDirty, isSubmitting } = form.formState

  async function onSubmit(values: Values) {
    const changed = Object.entries(values).filter(
      ([key, value]) => value !== defaultValues[key as keyof Values]
    )
    if (changed.length === 0) {
      toast.info(t('No changes to save'))
      return
    }
    for (const [key, value] of changed) {
      await updateOption.mutateAsync({ key, value: String(value) })
    }
    form.reset(values)
  }

  return (
    <SettingsSection title={t('Redemption reward')}>
      <Form {...form}>
        <SettingsForm onSubmit={form.handleSubmit(onSubmit)} autoComplete='off'>
          <SettingsPageFormActions
            onSave={form.handleSubmit(onSubmit)}
            isSaving={updateOption.isPending || isSubmitting}
            isSaveDisabled={!isDirty}
            saveLabel='Save redemption reward settings'
          />
          <FormField
            control={form.control}
            name='RedemptionRewardIntervalDays'
            render={({ field }) => (
              <FormItem className='max-w-md'>
                <FormLabel>{t('Reward claim interval (days)')}</FormLabel>
                <FormControl>
                  <Input type='number' min={1} max={3650} step={1} {...field} />
                </FormControl>
                <FormDescription>
                  {t(
                    'A user can successfully redeem one reward within this interval'
                  )}
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className='grid max-w-3xl gap-5 border-t pt-6 sm:grid-cols-2'>
            <FormField control={form.control} name='FirstTopUpDiscountEnabled' render={({ field }) => (
              <FormItem><FormLabel>{t('First deposit discount')}</FormLabel><FormControl><input type='checkbox' checked={field.value} onChange={field.onChange} /></FormControl><FormDescription>{t('Users without a successful payment receive this discount')}</FormDescription></FormItem>
            )} />
            <FormField control={form.control} name='FirstTopUpDiscountRatio' render={({ field }) => (
              <FormItem><FormLabel>{t('First deposit discount ratio')}</FormLabel><FormControl><Input type='number' min={0.01} max={1} step={0.01} {...field} /></FormControl><FormDescription>{t('0.9 means 10% OFF')}</FormDescription><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name='TopUpDiscountCode' render={({ field }) => (
              <FormItem><FormLabel>{t('Top-up discount code')}</FormLabel><FormControl><Input maxLength={64} placeholder={t('Leave empty to disable')} {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name='TopUpDiscountRatio' render={({ field }) => (
              <FormItem><FormLabel>{t('Discount ratio')}</FormLabel><FormControl><Input type='number' min={0.01} max={1} step={0.01} {...field} /></FormControl><FormDescription>{t('Enter a decimal from 0 to 1, for example 0.8')}</FormDescription><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name='TopUpDiscountPeriodDays' render={({ field }) => (
              <FormItem><FormLabel>{t('Usage period (days)')}</FormLabel><FormControl><Input type='number' min={1} max={3650} step={1} {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name='TopUpDiscountMaxUses' render={({ field }) => (
              <FormItem><FormLabel>{t('Uses per period')}</FormLabel><FormControl><Input type='number' min={1} max={3650} step={1} {...field} /></FormControl><FormDescription>{t('For example, 3 uses every 30 days')}</FormDescription><FormMessage /></FormItem>
            )} />
          </div>
        </SettingsForm>
      </Form>
    </SettingsSection>
  )
}
