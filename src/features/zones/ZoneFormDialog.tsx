import { zodResolver } from '@hookform/resolvers/zod'
import type { Polygon } from 'geojson'
import { Loader2 } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { useApiMutation } from '@/lib/queries'
import type { Zone } from '@/lib/types'

type T = (key: string, opts?: Record<string, unknown>) => string

const makeSchema = (t: T) =>
  z.object({
    name: z.string().trim().min(1, t('form.errName')),
    capacity: z
      .string()
      .trim()
      .refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) > 0), t('form.errCapacity')),
    sensitive: z.boolean(),
    restricted: z.boolean(),
  })
type Values = z.infer<ReturnType<typeof makeSchema>>

export function ZoneFormDialog({
  open,
  onOpenChange,
  zone,
  area,
  defaultName,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Zone à modifier ; absente pour une création. */
  zone?: Zone
  /** Tracé dessiné (création) */
  area?: Polygon
  /** Nom proposé à la création (lieu recherché) */
  defaultName?: string
}) {
  const { t } = useTranslation('zones')
  const { settings } = useMe()
  const resolver = useMemo(() => zodResolver(makeSchema(t)), [t])
  const form = useForm<Values>({ resolver })
  const { errors } = form.formState

  useEffect(() => {
    if (open) {
      form.reset({
        name: zone?.name ?? defaultName ?? '',
        capacity: zone?.capacity ? String(zone.capacity) : '',
        sensitive: zone?.sensitive ?? false,
        restricted: zone?.restricted ?? false,
      })
    }
  }, [open, zone, defaultName, form])

  const save = useApiMutation(
    async (values: Values) => {
      const body = {
        name: values.name,
        capacity: values.capacity === '' ? null : Number(values.capacity),
        sensitive: values.sensitive,
        restricted: values.restricted,
      }
      if (zone) await api.patch(`/zones/${zone.id}`, body)
      else await api.post('/zones', { ...body, area })
    },
    {
      success: zone ? t('form.updatedToast') : t('form.createdToast'),
      invalidate: [['zones']],
      onSuccess: () => onOpenChange(false),
    },
  )

  const toggle = (name: 'sensitive' | 'restricted', label: string, description: string) => (
    <Controller
      control={form.control}
      name={name}
      render={({ field }) => (
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor={name}>{label}</FieldLabel>
            <FieldDescription>{description}</FieldDescription>
          </FieldContent>
          <Switch id={name} checked={field.value} onCheckedChange={field.onChange} />
        </Field>
      )}
    />
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{zone ? t('form.titleEdit') : t('form.titleCreate')}</DialogTitle>
          <DialogDescription>{zone ? t('form.descEdit') : t('form.descCreate')}</DialogDescription>
        </DialogHeader>
        <form id="zone-form" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="zone-name">{t('form.name')}</FieldLabel>
              <Input id="zone-name" autoFocus aria-invalid={!!errors.name} {...form.register('name')} />
              <FieldError errors={[errors.name]} />
            </Field>
            <Field data-invalid={!!errors.capacity}>
              <FieldLabel htmlFor="zone-capacity">{t('form.capacity')}</FieldLabel>
              <Input
                id="zone-capacity"
                inputMode="numeric"
                placeholder={t('form.capacityPlaceholder')}
                aria-invalid={!!errors.capacity}
                {...form.register('capacity')}
              />
              <FieldDescription>{t('form.capacityHint')}</FieldDescription>
              <FieldError errors={[errors.capacity]} />
            </Field>
            {toggle('sensitive', t('form.sensitive'), t('form.sensitiveDesc'))}
            {!settings.useGroups && toggle('restricted', t('form.restricted'), t('form.restrictedDesc'))}
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('cancel')}
          </Button>
          <Button type="submit" form="zone-form" disabled={save.isPending}>
            {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {t('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
