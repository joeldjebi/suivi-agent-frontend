import { Loader2 } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Checkbox } from '@/components/ui/checkbox'
import { FieldsEditor, fieldsError, fromDrafts, toDrafts, type DraftField } from '@/components/app/fields-editor'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api } from '@/lib/api'
import { ImportDialog } from '@/components/app/import-dialog'
import { useApiMutation, useMissionTypes } from '@/lib/queries'
import { useOutletForm } from './outlets'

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

/** Import d'une liste Excel ou CSV, à partir du modèle (champs de la fiche compris). */
export function OutletImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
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
    />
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
