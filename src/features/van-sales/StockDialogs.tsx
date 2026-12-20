import { Loader2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import { useApiMutation } from '@/lib/queries'
import { formatQuantity, useProducts } from '../products/products'
import { emptyLine, LinesEditor, linesBody, LocationSelect, MovementLines, movementRoute, type LineDraft } from './stock-ui'
import { useStockLevels, type StockLocation, type StockMovement } from './van-sales'

export type StockAction = 'receipt' | 'load' | 'loss' | 'inventory'

/** Entrée au dépôt, chargement d'un camion, casse ou perte, inventaire. */
export function StockActionDialog({
  action,
  onClose,
  locations,
  locationId,
}: {
  action: StockAction
  onClose: () => void
  locations: StockLocation[]
  /** Emplacement présélectionné */
  locationId?: string
}) {
  const { t } = useTranslation('vanSales')
  const products = useProducts()
  const own = useMemo(() => (products.data ?? []).filter((p) => p.own && p.isActive), [products.data])
  const depots = locations.filter((l) => l.kind === 'depot' && l.isActive)
  const vans = locations.filter((l) => l.kind === 'van' && l.isActive)
  const preset = locations.find((l) => l.id === locationId)
  const [depotId, setDepotId] = useState(preset?.kind === 'depot' ? preset.id : depots.length === 1 ? depots[0].id : '')
  const [vanId, setVanId] = useState(preset?.kind === 'van' ? preset.id : '')
  const [placeId, setPlaceId] = useState(preset?.id ?? '')
  const [lines, setLines] = useState<LineDraft[]>([emptyLine()])
  const [note, setNote] = useState('')

  // Stock de l'emplacement d'où part la marchandise (ou compté).
  const source = action === 'load' ? depotId : action === 'loss' || action === 'inventory' ? placeId : ''
  const levels = useStockLevels(source || undefined)
  const available = useMemo(
    () => (source && levels.data ? Object.fromEntries(levels.data.products.map((p) => [p.id, p.quantities[source] ?? 0])) : undefined),
    [levels.data, source],
  )
  // Inventaire : une ligne par produit, préremplie avec le stock connu ; seules les saisies sont gardées.
  const [edits, setEdits] = useState<Record<string, string>>({})
  const counted = (productId: string) => edits[productId] ?? String(available?.[productId] ?? 0)

  const body = linesBody(lines, own)
  const save = useApiMutation(
    async () => {
      if (action === 'receipt') return api.post('/stock/receipts', { depotId, lines: body, note: note.trim() || undefined })
      if (action === 'load') return api.post('/stock/loads', { depotId, vanId, lines: body, note: note.trim() || undefined })
      if (action === 'loss')
        return api.post('/stock/losses', { clientId: crypto.randomUUID(), locationId: placeId, lines: body, note: note.trim() })
      return api.post<{ differences: number }>('/stock/inventories', {
        locationId: placeId,
        note: note.trim() || undefined,
        lines: own
          .map((p) => ({ productId: p.id, value: counted(p.id) }))
          .filter((l) => l.value !== '')
          .map((l) => ({ productId: l.productId, counted: Number(l.value.replace(',', '.')) })),
      })
    },
    { success: t(`dlg.${action}.success`), invalidate: [['stock'], ['van-sales']], onSuccess: onClose },
  )
  const valid =
    action === 'receipt'
      ? !!depotId && body.length > 0
      : action === 'load'
        ? !!depotId && !!vanId && body.length > 0
        : action === 'loss'
          ? !!placeId && body.length > 0 && !!note.trim()
          : !!placeId && !!available && own.length > 0

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t(`dlg.${action}.title`)}</DialogTitle>
          <DialogDescription>{t(`dlg.${action}.desc`)}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          {(action === 'receipt' || action === 'load') && (
            <Field>
              <FieldLabel htmlFor="stock-depot">{action === 'load' ? t('field.fromDepot') : t('field.depot')}</FieldLabel>
              <LocationSelect id="stock-depot" value={depotId} onChange={setDepotId} locations={depots} placeholder={t('field.chooseDepot')} />
            </Field>
          )}
          {action === 'load' && (
            <Field>
              <FieldLabel htmlFor="stock-van">{t('field.van')}</FieldLabel>
              <LocationSelect id="stock-van" value={vanId} onChange={setVanId} locations={vans} placeholder={t('field.chooseVan')} />
            </Field>
          )}
          {(action === 'loss' || action === 'inventory') && (
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="stock-place">{t('field.place')}</FieldLabel>
              <LocationSelect
                id="stock-place"
                value={placeId}
                onChange={setPlaceId}
                locations={locations.filter((l) => l.isActive)}
                placeholder={t('field.choose')}
              />
            </Field>
          )}
        </div>

        {action === 'inventory' ? (
          placeId && (
            <div className="flex flex-col divide-y rounded-lg border">
              {own.map((p) => {
                const known = available?.[p.id] ?? 0
                const value = counted(p.id)
                const diff = value === '' ? 0 : Number(value.replace(',', '.')) - known
                return (
                  <label key={p.id} className="flex flex-wrap items-center gap-2 p-2 text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">
                        {p.name} {p.format}
                      </span>
                      <span className="text-xs text-muted-foreground">{t('inv.known', { qty: formatQuantity(known, p) })}</span>
                    </span>
                    <Input
                      className="w-28"
                      inputMode="decimal"
                      aria-label={t('inv.countedLabel', { name: p.name })}
                      value={value}
                      onChange={(e) => setEdits({ ...edits, [p.id]: e.target.value.replace(/[^\d.,]/g, '') })}
                    />
                    <span className={`w-20 text-right text-xs tabular-nums ${diff ? 'text-status-alert' : 'text-muted-foreground'}`}>
                      {diff ? `${diff > 0 ? '+' : ''}${diff.toLocaleString('fr-FR')}` : '='}
                    </span>
                  </label>
                )
              })}
            </div>
          )
        ) : (
          <LinesEditor lines={lines} onChange={setLines} products={own} available={available} />
        )}

        <Field>
          <FieldLabel htmlFor="stock-note">{action === 'loss' ? t('field.reason') : t('field.noteOptional')}</FieldLabel>
          <Textarea
            id="stock-note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={action === 'loss' ? t('lossDialog.notePlaceholder') : undefined}
          />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common:cancel')}
          </Button>
          <Button disabled={!valid || save.isPending} onClick={() => save.mutate(undefined)}>
            {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {t(`dlg.${action}.submit`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Confirmation d'un chargement ou d'un retour, avec les quantités réellement reçues. */
export function ConfirmMovementDialog({ movement, onClose }: { movement: StockMovement; onClose: () => void }) {
  const { t } = useTranslation('vanSales')
  const [received, setReceived] = useState<Record<string, string>>(() =>
    Object.fromEntries(movement.lines.map((l) => [l.productId, String(l.quantity)])),
  )
  const [note, setNote] = useState('')
  const confirm = useApiMutation(
    () =>
      api.post(`/stock/movements/${movement.id}/confirm`, {
        note: note.trim() || undefined,
        lines: movement.lines.map((l) => ({ productId: l.productId, received: Number((received[l.productId] || '0').replace(',', '.')) })),
      }),
    { success: t('confirm.success'), invalidate: [['stock'], ['van-sales']], onSuccess: onClose },
  )
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('confirm.title', { label: movement.label.toLowerCase() })}</DialogTitle>
          <DialogDescription>{t('confirm.desc', { route: movementRoute(movement, t) })}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col divide-y rounded-lg border">
          {movement.lines.map((l) => (
            <label key={l.productId} className="flex items-center gap-2 p-2 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{l.name}</span>
                <span className="text-xs text-muted-foreground">{t('confirm.sent', { qty: formatQuantity(l.quantity, l) })}</span>
              </span>
              <Input
                className="w-28"
                inputMode="decimal"
                aria-label={t('confirm.receivedLabel', { name: l.name })}
                value={received[l.productId] ?? ''}
                onChange={(e) => setReceived({ ...received, [l.productId]: e.target.value.replace(/[^\d.,]/g, '') })}
              />
            </label>
          ))}
        </div>
        <Field>
          <FieldLabel htmlFor="confirm-note">{t('field.noteOptional')}</FieldLabel>
          <Input id="confirm-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('confirm.notePlaceholder')} />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('g.back')}
          </Button>
          <Button disabled={confirm.isPending} onClick={() => confirm.mutate(undefined)}>
            {confirm.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {t('confirm.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Annulation d'un chargement ou d'un retour en attente (motif obligatoire). */
export function CancelMovementDialog({ movement, onClose }: { movement: StockMovement; onClose: () => void }) {
  const { t } = useTranslation('vanSales')
  const [reason, setReason] = useState('')
  const cancel = useApiMutation(() => api.post(`/stock/movements/${movement.id}/cancel`, { reason: reason.trim() }), {
    success: t('cancelMove.success'),
    invalidate: [['stock'], ['van-sales']],
    onSuccess: onClose,
  })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('cancelMove.title', { label: movement.label.toLowerCase() })}</DialogTitle>
          <DialogDescription>{t('cancelMove.desc')}</DialogDescription>
        </DialogHeader>
        <MovementLines movement={movement} />
        <Field>
          <FieldLabel htmlFor="cancel-movement">{t('field.reason')}</FieldLabel>
          <Textarea
            id="cancel-movement"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('cancelMove.reasonPlaceholder')}
          />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('g.back')}
          </Button>
          <Button variant="destructive" disabled={!reason.trim() || cancel.isPending} onClick={() => cancel.mutate(undefined)}>
            {cancel.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {t('cancelMove.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
