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
import { lazy, Suspense, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'

import {
  sideDrawerContentClassName,
  sideDrawerFooterClassName,
  sideDrawerFormClassName,
  sideDrawerHeaderClassName,
} from '@/components/drawer-layout'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

import { FallbackRuleForm, type FallbackRuleDraft } from './rule-form'
import type { useFallbackChannels } from './use-fallback-channels'

const FallbackTopology = lazy(() =>
  import('./topology').then((module) => ({ default: module.FallbackTopology }))
)

export function FallbackRuleDrawer(props: {
  rule: FallbackRuleDraft | null
  enabled: boolean
  channels: ReturnType<typeof useFallbackChannels>
  returnFocus: RefObject<HTMLButtonElement | null>
  isDirty: boolean
  isSaving: boolean
  onClose: () => void
  onChange: (updater: (rule: FallbackRuleDraft) => FallbackRuleDraft) => void
  onRemove: () => void
  onSave: () => void
}) {
  const { t } = useTranslation()
  return (
    <Sheet
      open={!!props.rule}
      onOpenChange={(open) => {
        if (!open && !props.isSaving) props.onClose()
      }}
    >
      {props.rule && (
        <SheetContent
          className={sideDrawerContentClassName('sm:max-w-4xl')}
          finalFocus={props.returnFocus}
          showCloseButton={false}
        >
          <SheetHeader className={sideDrawerHeaderClassName()}>
            <SheetTitle className='break-all'>
              {props.rule.name || t('Add fallback rule')}
            </SheetTitle>
            <SheetDescription>
              {t(
                'View and edit this rule. Changes remain in the draft until you save the fallback configuration.'
              )}
            </SheetDescription>
          </SheetHeader>
          <Tabs
            key={props.rule.draftKey}
            defaultValue='details'
            className='min-h-0 flex-1 gap-0 overflow-hidden'
          >
            <TabsList className='mx-4 my-3 shrink-0 sm:mx-6'>
              <TabsTrigger value='details'>{t('Details')}</TabsTrigger>
              <TabsTrigger value='topology'>
                {t('Routing topology')}
              </TabsTrigger>
            </TabsList>
            <div className={sideDrawerFormClassName()}>
              {props.channels.isError && (
                <ErrorState
                  title={t('Failed to fetch channels. Please try again later')}
                  onRetry={() => void props.channels.refetch()}
                />
              )}
              <TabsContent value='details' className='m-0 min-w-0'>
                <FallbackRuleForm
                  rule={props.rule}
                  channels={props.channels}
                  onChange={props.onChange}
                  onRemove={props.onRemove}
                />
              </TabsContent>
              <TabsContent value='topology' className='m-0 min-w-0'>
                <Suspense fallback={<LoadingState />}>
                  <FallbackTopology
                    rule={props.rule}
                    enabled={props.enabled}
                    channels={props.channels.data}
                  />
                </Suspense>
              </TabsContent>
            </div>
          </Tabs>
          <SheetFooter className={sideDrawerFooterClassName()}>
            <SheetClose
              render={
                <Button
                  type='button'
                  variant='outline'
                  disabled={props.isSaving}
                />
              }
            >
              {t('Close')}
            </SheetClose>
            <Button
              type='button'
              disabled={!props.isDirty || props.isSaving}
              onClick={props.onSave}
            >
              {props.isSaving ? t('Saving...') : t('Save Changes')}
            </Button>
          </SheetFooter>
        </SheetContent>
      )}
    </Sheet>
  )
}
