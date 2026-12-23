import { Loader2, MapPin, Trash2, UserCheck, UserPlus } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Checkbox } from '@/components/ui/checkbox'
import { FieldsEditor, fieldsError, fromDrafts, toDrafts, type DraftField } from '@/components/app/fields-editor'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { ImportDialog, type ImportResult } from '@/components/app/import-dialog'
import { useApiMutation, useMissionTypes } from '@/lib/queries'
import { type PendingAgent, useOutletForm } from './outlets'

/** Champs de la fiche des points de vente, propres à la structure. */
export function OutletFieldsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation('outlets')
  const form = useOutletForm()
  const [fields, setFields] = useState<DraftField[]>([])
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (open && form.data) {
      setFields(toDrafts(form.data.fields))
      setError(null)
    }
  }, [open, form.data])
  const save = useApiMutation(() => api.put('/outlets/form', { fields: fromDrafts(fields) }), {
    success: t('toast.sheetSaved'),
    invalidate: [['outlets']],
    onSuccess: () => onOpenChange(false),
  })
  const submit = () => {
    const invalid = fieldsError(fields, t)
    if (invalid) return setError(invalid)
    setError(null)
    save.mutate(undefined)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('fields.title')}</DialogTitle>
          <DialogDescription>{t('fields.desc')}</DialogDescription>
        </DialogHeader>
        <FieldsEditor
          title={t('fields.extraTitle')}
          fields={fields}
          onChange={setFields}
          savedKeys={form.data?.fields.map((f) => f.key)}
          emptyText={t('fields.empty')}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common:cancel')}
          </Button>
          <Button onClick={submit} disabled={save.isPending || !form.data}>
            {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {t('common:save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Compléments de l'import des points de vente (voir POST /outlets/import). */
interface OutletImportExtra {
  assigned?: number
  unknownAgents?: Pick<PendingAgent, 'name' | 'phone' | 'outlets'>[]
  approx?: { district: number; city: number }
}

/** Import d'une liste Excel ou CSV, à partir du modèle (champs de la fiche compris). */
export function OutletImportDialog({
  open,
  onOpenChange,
  onCreateAgents,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** « Créer ces agents » : ouvre la création des comptes des commerciaux inconnus */
  onCreateAgents: () => void
}) {
  const { t } = useTranslation('outlets')
  return (
    <ImportDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('import.title')}
      description={t('import.desc')}
      url="/outlets/import"
      templateFilename="modele-points-de-vente.xlsx"
      invalidate={[['outlets']]}
      noun={{
        one: t('import.noun.one'),
        many: t('import.noun.many'),
        added: t('import.noun.added'),
        addedMany: t('import.noun.addedMany'),
      }}
      hint={t('import.hint')}
      summary={(result) => (
        <OutletImportSummary
          result={result as ImportResult & OutletImportExtra}
          onCreateAgents={() => {
            onOpenChange(false)
            onCreateAgents()
          }}
        />
      )}
    />
  )
}

/** Commerciaux retrouvés ou à créer, positions approximatives posées. */
function OutletImportSummary({
  result,
  onCreateAgents,
}: {
  result: OutletImportExtra
  onCreateAgents: () => void
}) {
  const { t } = useTranslation('outlets')
  const approx = (result.approx?.district ?? 0) + (result.approx?.city ?? 0)
  const unknown = result.unknownAgents ?? []
  const creatable = unknown.filter((a) => a.phone)
  if (!result.assigned && !approx && !unknown.length) return null
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {!!result.assigned && (
        <li className="flex items-start gap-2">
          <UserCheck className="mt-0.5 size-4 shrink-0 text-status-active" aria-hidden />
          {t('import.assigned', { count: result.assigned })}
        </li>
      )}
      {approx > 0 && (
        <li className="flex items-start gap-2">
          <MapPin className="mt-0.5 size-4 shrink-0 text-status-paused" aria-hidden />
          <span>
            {t('import.approx', { count: approx })}
            {!!result.approx?.city && ` ${t('import.approxCity', { count: result.approx.city })}`}
          </span>
        </li>
      )}
      {unknown.length > 0 && (
        <li className="flex flex-col gap-2 rounded-lg border border-status-paused/30 bg-status-paused/5 p-3">
          <span className="flex items-start gap-2">
            <UserPlus className="mt-0.5 size-4 shrink-0 text-status-paused" aria-hidden />
            {t('import.unknownAgents', { count: unknown.length })}
          </span>
          {creatable.length > 0 && (
            <Button size="sm" className="self-start" onClick={onCreateAgents}>
              <UserPlus aria-hidden /> {t('import.createAgents', { count: creatable.length })}
            </Button>
          )}
        </li>
      )}
    </ul>
  )
}

interface VisitForm {
  id: string
  name: string
}

/**
 * Formulaires proposés à l'agent pour visiter un point de vente sans mission (socle commun :
 * les mêmes formulaires que les missions).
 */
export function VisitFormsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation('outlets')
  const types = useMissionTypes()
  const current = useQuery({
    queryKey: ['outlets', 'visit-forms'],
    enabled: open,
    queryFn: async () => (await api.get<VisitForm[]>('/outlets/visit-forms')).data,
  })
  const [selected, setSelected] = useState<string[]>([])
  useEffect(() => {
    if (open && current.data) setSelected(current.data.map((f) => f.id))
  }, [open, current.data])
  const save = useApiMutation(() => api.put('/outlets/visit-forms', { typeIds: selected }), {
    success: t('toast.visitFormsSaved'),
    invalidate: [['outlets', 'visit-forms']],
    onSuccess: () => onOpenChange(false),
  })
  const active = (types.data ?? []).filter((mt) => mt.isActive)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('visitForms.title')}</DialogTitle>
          <DialogDescription>{t('visitForms.desc')}</DialogDescription>
        </DialogHeader>
        {active.length === 0 ? (
          <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
            {t('visitForms.none')}{' '}
            <Link to="/mission-types" className="font-medium text-primary underline-offset-2 hover:underline">
              {t('visitForms.create')}
            </Link>
          </p>
        ) : (
          <ul className="flex flex-col divide-y rounded-md border">
            {active.map((mt) => (
              <li key={mt.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-muted">
                  <Checkbox
                    checked={selected.includes(mt.id)}
                    onCheckedChange={(c) => setSelected((l) => (c ? [...l, mt.id] : l.filter((id) => id !== mt.id)))}
                  />
                  <span className="flex-1">
                    <span className="block font-medium">{mt.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {t('visitForms.fieldCount', { count: mt.fields.length })}
                      {mt.fields.some((f) => f.type === 'products') && ` · ${t('visitForms.perProduct')}`}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {selected.length === 0 && active.length > 0 && <p className="text-xs text-status-paused">{t('visitForms.warning')}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common:cancel')}
          </Button>
          <Button onClick={() => save.mutate(undefined)} disabled={save.isPending || !current.data}>
            {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {t('common:save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Nom comparé sans majuscules, accents ni espaces autour, comme côté serveur. */
const plain = (s: string) =>
  s
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/**
 * Vide tous les points de vente de la structure (administrateur). Irréversible : commandes,
 * paiements et historique partent avec eux ; confirmation en retapant le nom de la structure.
 */
export function PurgeOutletsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation('outlets')
  const { tenant } = useMe()
  const id = useId()
  const [confirm, setConfirm] = useState('')
  const nameOk = plain(confirm) === plain(tenant.name)
  const close = () => {
    setConfirm('')
    onOpenChange(false)
  }
  const purge = useApiMutation(
    async () =>
      (await api.post<{ deleted: number; orders: number; payments: number; visits: number }>('/outlets/purge', { confirm })).data,
    {
      invalidate: [['outlets']],
      onSuccess: (r) => {
        toast.success(t('toast.purged', { count: r.deleted }))
        close()
      },
    },
  )

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('purge.title')}</DialogTitle>
          <DialogDescription>{t('purge.desc')}</DialogDescription>
        </DialogHeader>
        <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{t('purge.warning')}</p>
        <Field data-invalid={confirm !== '' && !nameOk}>
          <FieldLabel htmlFor={`${id}-name`}>
            {t('purge.label')} <span className="font-semibold">{tenant.name}</span>
          </FieldLabel>
          <Input id={`${id}-name`} value={confirm} autoComplete="off" onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            {t('common:cancel')}
          </Button>
          <Button variant="destructive" disabled={!nameOk || purge.isPending} onClick={() => purge.mutate(undefined)}>
            {purge.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Trash2 aria-hidden />}
            {t('purge.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
