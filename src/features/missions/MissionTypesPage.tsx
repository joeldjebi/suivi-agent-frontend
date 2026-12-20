import { Feature, FieldType } from '@suivi/shared'
import { Coins, Loader2, PenLine, Plus, Shapes, Store, Trash2 } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { VisitFormsDialog } from '../outlets/OutletAdminDialogs'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyState, Page, PageHeader, QueryState } from '@/components/app/page'
import { impactLabels, RemoveDialog } from '@/components/app/remove-dialog'
import { StatusPill } from '@/components/app/status'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useApiMutation, useMissionTypes } from '@/lib/queries'
import { useFeature } from '@/lib/subscription'
import type { MissionType } from '@/lib/types'
import { ExportButton } from '@/components/app/export-button'
import { PayFields } from '../payroll/PayFields'
import { describePay, draftFrom, draftInvalid, payFromDraft, type PayDraft } from '../payroll/pay-draft'
import { CircleSlash } from 'lucide-react'
import { useOpenFromQuery } from '@/lib/use-open-from-query'
import { FieldsEditor, fieldsError, fromDrafts, toDrafts, type DraftField } from '@/components/app/fields-editor'

function TypeDialog({
  open,
  onOpenChange,
  type,
  onCreated,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  type?: MissionType
  /** Formulaire créé (ex. proposé aussitôt pour les visites) */
  onCreated?: (id: string) => Promise<unknown>
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <TypeForm type={type} onDone={() => onOpenChange(false)} onCreated={onCreated} />
      </DialogContent>
    </Dialog>
  )
}

function TypeForm({ type, onDone, onCreated }: { type?: MissionType; onDone: () => void; onCreated?: (id: string) => Promise<unknown> }) {
  const { t } = useTranslation('missions')
  const [name, setName] = useState(type?.name ?? '')
  const [nameEn, setNameEn] = useState(type?.nameEn ?? '')
  const [description, setDescription] = useState(type?.description ?? '')
  const [descriptionEn, setDescriptionEn] = useState(type?.descriptionEn ?? '')
  const [fields, setFields] = useState<DraftField[]>(() => toDrafts(type?.fields))
  const [error, setError] = useState<string | null>(null)
  // Rémunération (formule Entreprise) : la grille de chaque agent par défaut.
  const payroll = useFeature(Feature.Payroll)
  const productAudits = useFeature(Feature.ProductAudits)
  const [ownPay, setOwnPay] = useState(!!type?.pay)
  const [pay, setPay] = useState<PayDraft>(() => draftFrom(type?.pay))
  const hasNumber = fields.some((f) => f.type === FieldType.Number)

  const save = useApiMutation(
    () => {
      const body = {
        name: name.trim(),
        name_en: nameEn.trim() || undefined,
        description: description.trim() || undefined,
        description_en: descriptionEn.trim() || undefined,
        fields: fromDrafts(fields),
      }
      return (async () => {
        const saved = type ? await api.patch(`/mission-types/${type.id}`, body) : await api.post<MissionType>('/mission-types', body)
        const id = type?.id ?? (saved.data as MissionType).id
        if (payroll && ownPay) {
          const p = payFromDraft(pay)
          await api.put(`/mission-types/${id}/pay`, { ...p, commissionPercent: hasNumber ? p.commissionPercent : null })
        } else if (payroll && type?.pay) {
          await api.delete(`/mission-types/${id}/pay`)
        }
        if (!type) await onCreated?.(id)
        return saved
      })()
    },
    {
      success: type ? t('types.updatedToast') : t('types.createdToast'),
      invalidate: [['mission-types'], ['missions'], ['pay'], ['outlets', 'visit-forms']],
      onSuccess: onDone,
    },
  )

  const submit = () => {
    if (!name.trim()) return setError(t('types.errName'))
    const invalid = fieldsError(fields, t)
    if (invalid) return setError(invalid)
    if (payroll && ownPay && draftInvalid(pay, t)) return setError(draftInvalid(pay, t))
    setError(null)
    save.mutate(undefined)
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{type ? t('types.dialogTitleEdit') : t('types.dialogTitleCreate')}</DialogTitle>
        <DialogDescription>{t('types.dialogDesc')}</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="type-name">{t('types.name')}</FieldLabel>
            <Input id="type-name" autoFocus placeholder={t('types.namePlaceholder')} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="type-description">{t('types.typeDescription')}</FieldLabel>
            <Input id="type-description" value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="type-name-en">{t('types.nameEn')}</FieldLabel>
            <Input id="type-name-en" placeholder={t('types.enPlaceholder')} value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="type-description-en">{t('types.descriptionEn')}</FieldLabel>
            <Input
              id="type-description-en"
              placeholder={t('types.enPlaceholder')}
              value={descriptionEn}
              onChange={(e) => setDescriptionEn(e.target.value)}
            />
          </Field>
        </div>

        <FieldsEditor
          fields={fields}
          onChange={setFields}
          savedKeys={type?.fields.map((f) => f.key)}
          emptyText={t('types.fieldsEmpty')}
          allowProducts={productAudits}
        />
        {payroll && (
          <div className="flex flex-col gap-3 rounded-lg border p-3">
            <div className="flex flex-col gap-0.5">
              <p className="flex items-center gap-2 text-sm font-medium">
                <Coins className="size-4 text-muted-foreground" aria-hidden /> {t('types.paySectionTitle')}
              </p>
              <p className="text-xs text-muted-foreground">{t('types.paySectionDesc')}</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t('types.paySectionTitle')}>
              {(
                [
                  [false, t('types.payGridOption'), t('types.payGridOptionHint')],
                  [true, t('types.payOwnOption'), t('types.payOwnOptionHint')],
                ] as const
              ).map(([value, label, hint]) => (
                <button
                  key={label}
                  type="button"
                  role="radio"
                  aria-checked={ownPay === value}
                  onClick={() => setOwnPay(value)}
                  className={cn(
                    'flex flex-col items-start gap-0.5 rounded-md border p-3 text-left text-sm transition-colors hover:bg-muted/50',
                    ownPay === value && 'border-primary bg-primary/5 ring-1 ring-primary',
                  )}
                >
                  <span className="font-medium">{label}</span>
                  <span className="text-xs text-muted-foreground">{hint}</span>
                </button>
              ))}
            </div>
            {ownPay && <PayFields draft={pay} onChange={setPay} commission={hasNumber} lead id="tp" />}
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </FieldGroup>
      <DialogFooter>
        <Button variant="outline" onClick={onDone}>
          {t('cancel')}
        </Button>
        <Button onClick={submit} disabled={save.isPending}>
          {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
          {t('save')}
        </Button>
      </DialogFooter>
    </>
  )
}

/**
 * Formulaires (socle commun aux missions et aux points de vente). `visits` : la page des
 * formulaires de visite (rubrique Points de vente) — ceux proposés aux agents pour visiter un
 * point de vente sans mission, réglés ici d'un interrupteur.
 */
export function MissionTypesPage({ visits = false }: { visits?: boolean }) {
  const { t } = useTranslation('missions')
  const all = useMissionTypes(true)
  const outlets = useFeature(Feature.PointsOfSale)
  const visitForms = useQuery({
    queryKey: ['outlets', 'visit-forms'],
    enabled: visits,
    queryFn: async () => (await api.get<{ id: string }[]>('/outlets/visit-forms')).data,
  })
  const proposed = useMemo(() => new Set(visitForms.data?.map((f) => f.id) ?? []), [visitForms.data])
  const setProposed = (ids: string[]) => api.put('/outlets/visit-forms', { typeIds: ids })
  const toggleVisit = useApiMutation(
    (t: MissionType) => setProposed(proposed.has(t.id) ? [...proposed].filter((id) => id !== t.id) : [...proposed, t.id]),
    { invalidate: [['outlets', 'visit-forms']] },
  )
  // Visites : les formulaires actifs seulement, ceux proposés aux agents d'abord.
  const types = useMemo(
    () =>
      visits && all.data
        ? { ...all, data: all.data.filter((t) => t.isActive).sort((a, b) => Number(proposed.has(b.id)) - Number(proposed.has(a.id))) }
        : all,
    [visits, all, proposed],
  ) as typeof all
  const payroll = useFeature(Feature.Payroll)
  const [dialog, setDialog] = useState<{ open: boolean; type?: MissionType }>({ open: false })
  const [removing, setRemoving] = useState<MissionType | null>(null)
  useOpenFromQuery(() => setDialog({ open: true }))
  const toggleActive = useApiMutation((t: MissionType) => api.patch(`/mission-types/${t.id}`, { isActive: !t.isActive }), {
    invalidate: [['mission-types']],
  })

  return (
    <Page>
      <PageHeader
        title={visits ? t('types.visitFormsTitle') : t('types.formsTitle')}
        description={visits ? t('types.visitFormsDesc') : t('types.formsDesc')}
        actions={
          <Button onClick={() => setDialog({ open: true })}>
            <Plus aria-hidden /> {visits ? t('types.newForm') : t('types.newType')}
          </Button>
        }
      />
      {visits && visitForms.data && !proposed.size && !!types.data?.length && (
        <p className="rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm">{t('types.noProposedWarning')}</p>
      )}
      {!visits && outlets && <VisitFormsCard />}
      <QueryState query={types}>
        {!types.data?.length ? (
          visits ? (
            <EmptyState icon={Shapes} title={t('types.emptyVisitTitle')} description={t('types.emptyVisitDesc')} />
          ) : (
            <EmptyState icon={Shapes} title={t('types.emptyTypesTitle')} description={t('types.emptyTypesDesc')} />
          )
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {types.data.map((mt) => (
              <article key={mt.id} className="flex flex-col gap-3 rounded-lg border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="flex items-center gap-2 font-semibold">
                      {mt.name}
                      {!mt.isActive && <StatusPill tone="ended" icon={CircleSlash} label={t('types.disabledPill')} />}
                    </h2>
                    {mt.description && <p className="text-sm text-muted-foreground">{mt.description}</p>}
                  </div>
                  <div className="flex">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t('types.editAria', { name: mt.name })}
                      onClick={() => setDialog({ open: true, type: mt })}
                    >
                      <PenLine aria-hidden />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t('types.removeAria', { name: mt.name })}
                      onClick={() => setRemoving(mt)}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {mt.fields.length === 0 && <span className="text-sm text-muted-foreground">{t('types.noField')}</span>}
                  {mt.fields.map((f) => (
                    <Badge key={f.key} variant="secondary">
                      {f.label}
                      <span className="text-muted-foreground">
                        · {t(`common:fieldType.${f.type}`)}
                        {f.required ? ' *' : ''}
                      </span>
                    </Badge>
                  ))}
                </div>
                {payroll && (
                  <p className="flex items-start gap-2 text-xs text-muted-foreground">
                    <Coins className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    {mt.pay ? describePay(mt.pay, t).join(' · ') || t('types.payOwnEmpty') : t('types.payGrid')}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {visits ? (
                    <label className="flex items-center gap-2 text-sm">
                      <Switch
                        checked={proposed.has(mt.id)}
                        disabled={toggleVisit.isPending || !visitForms.data}
                        onCheckedChange={() => toggleVisit.mutate(mt)}
                      />
                      {t('types.proposedForVisits')}
                    </label>
                  ) : (
                    <label className="flex items-center gap-2 text-sm">
                      <Switch checked={mt.isActive} disabled={toggleActive.isPending} onCheckedChange={() => toggleActive.mutate(mt)} />
                      {t('types.proposedForMissions')}
                    </label>
                  )}
                  <ExportButton
                    size="sm"
                    path="/exports/submissions"
                    params={{ typeId: mt.id }}
                    description={t('types.exportDesc', { name: mt.name })}
                  />
                </div>
              </article>
            ))}
          </div>
        )}
      </QueryState>
      <TypeDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        type={dialog.type}
        onCreated={visits ? (id) => setProposed([...proposed, id]) : undefined}
      />
      <RemoveDialog
        target={removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        config={
          removing && {
            noun: t('types.removeNoun'),
            url: `/mission-types/${removing.id}`,
            deactivateEffect: t('types.removeDeactivateEffect'),
            impactLabels: impactLabels(t).missionType,
            invalidate: [['mission-types'], ['missions']],
          }
        }
      />
    </Page>
  )
}

/** Points de vente : les formulaires proposés pour une visite sans mission, et leur réglage. */
function VisitFormsCard() {
  const { t } = useTranslation('missions')
  const [open, setOpen] = useState(false)
  const forms = useQuery({
    queryKey: ['outlets', 'visit-forms'],
    queryFn: async () => (await api.get<{ id: string; name: string }[]>('/outlets/visit-forms')).data,
  })
  const names = forms.data?.map((f) => f.name) ?? []
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3 rounded-lg border p-4',
        forms.data && !names.length ? 'border-primary/40 bg-primary/5' : 'bg-card',
      )}
    >
      <Store className="size-5 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{t('types.visitCardTitle')}</p>
        <p className="text-sm text-muted-foreground">
          {!forms.data
            ? t('types.visitCardLoading')
            : names.length
              ? t('types.visitCardProposed', { names: names.join(', ') })
              : t('types.visitCardNone')}
        </p>
      </div>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {t('types.visitCardChoose')}
      </Button>
      <VisitFormsDialog open={open} onOpenChange={setOpen} />
    </div>
  )
}
