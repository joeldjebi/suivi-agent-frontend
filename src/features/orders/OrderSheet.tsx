import { Feature, ORDER_TRANSITIONS, OrderKind, OrderStatus, PaymentMethod, Role, SaleFlag } from '@suivi/shared'
import { AlertTriangle, FileDown, Loader2, MapPin, StickyNote, Truck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { QueryState } from '@/components/app/page'
import { StatusPill } from '@/components/app/status'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDateTime } from '@/lib/format'
import { useApiMutation } from '@/lib/queries'
import { formatMoney, useFeature } from '@/lib/subscription'
import { downloadReceipt, PAYMENT_METHODS } from '../van-sales/van-sales'
import { formatQuantity } from '../products/products'
import { ORDER_STATUS, orderStatusLabel, useOrder, type OrderDetail } from './orders'

/** Pastille du statut d'une commande. */
export function OrderStatusPill({ status }: { status: OrderStatus }) {
  const { t } = useTranslation('orders')
  const s = ORDER_STATUS[status]
  return <StatusPill tone={s.tone} icon={s.icon} label={orderStatusLabel(status, t)} />
}

/**
 * Détail d'une commande : lignes aux prix figés à la prise, historique des statuts, et les
 * suites possibles (livrée, payée, annulée avec motif).
 */
export function OrderSheet({ id, onOpenChange }: { id: string | null; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation('orders')
  const query = useOrder(id)
  const order = query.data
  const [cancelling, setCancelling] = useState(false)
  return (
    <>
      <Sheet open={!!id} onOpenChange={onOpenChange}>
        <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-lg">
          <SheetHeader className="border-b">
            <SheetTitle className="pr-8">
              {order
                ? order.kind === OrderKind.Sale
                  ? t('sheet.saleRef', { ref: order.reference })
                  : t('sheet.orderRef', { ref: order.reference })
                : t('sheet.orderFallback')}
            </SheetTitle>
            <SheetDescription>{order ? `${order.outletName} · ${formatDateTime(order.takenAt)}` : ' '}</SheetDescription>
          </SheetHeader>
          <QueryState query={query}>{order && <Detail order={order} onCancel={() => setCancelling(true)} />}</QueryState>
        </SheetContent>
      </Sheet>
      {order &&
        (order.kind === OrderKind.Sale ? (
          <CancelSaleDialog order={order} open={cancelling} onOpenChange={setCancelling} />
        ) : (
          <CancelDialog order={order} open={cancelling} onOpenChange={setCancelling} />
        ))}
    </>
  )
}

function Detail({ order, onCancel }: { order: OrderDetail; onCancel: () => void }) {
  const { t } = useTranslation('orders')
  const { user } = useMe()
  const vanSales = useFeature(Feature.VanSales)
  const [method, setMethod] = useState<PaymentMethod>(PaymentMethod.Cash)
  const [receipt, setReceipt] = useState(false)
  const advance = useApiMutation(
    (status: OrderStatus) => api.post(`/orders/${order.id}/status`, { status, ...(status === OrderStatus.Paid ? { method } : {}) }),
    { success: t('toast.updated'), invalidate: [['orders'], ['van-sales']] },
  )
  const isSale = order.kind === OrderKind.Sale
  // Le responsable fait avancer les commandes de son équipe ; l'agent, depuis l'app. Une vente
  // directe est déjà livrée : il reste à l'encaisser, ou à l'annuler (marchandise rendue au camion).
  const next =
    user.role === Role.Agent
      ? []
      : isSale
        ? order.status === OrderStatus.Cancelled
          ? []
          : [...(order.status === OrderStatus.Delivered ? [OrderStatus.Paid] : []), OrderStatus.Cancelled]
        : ORDER_TRANSITIONS[order.status]
  return (
    <div className="flex flex-col gap-5 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <OrderStatusPill status={order.status} />
        <span className="text-sm text-muted-foreground">
          {order.agentName}
          {order.priceListName && ` · ${t('detail.tariff', { name: order.priceListName })}`}
        </span>
      </div>
      {isSale && (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Truck className="size-4" aria-hidden /> {t('detail.directSale', { location: order.locationName ?? t('detail.vanFallback') })}
        </p>
      )}
      {order.flags.includes(SaleFlag.OutOfZone) && (
        <div className="flex items-start gap-2 rounded-lg border border-status-paused/30 bg-status-paused/5 p-3 text-sm">
          <MapPin className="mt-0.5 size-4 shrink-0 text-status-paused" aria-hidden />
          <span>
            <span className="font-medium">{t('detail.outOfZoneTitle')}</span> : {t('detail.outOfZoneBody')}
            {order.outOfZoneReason ? ` (« ${order.outOfZoneReason} »)` : ''}.
          </span>
        </div>
      )}
      {order.flags.some((f) => f !== SaleFlag.OutOfZone) && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-status-alert/30 bg-status-alert/5 p-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-alert" aria-hidden />
          <span>
            <span className="font-medium">
              {t('detail.toCheck', {
                flags: order.flags
                  .filter((f) => f !== SaleFlag.OutOfZone)
                  .map((f) => t(`saleFlag.${f}`).toLowerCase())
                  .join(', '),
              })}
            </span>{' '}
            {t('detail.toCheckRest')}
          </span>
        </div>
      )}
      {order.distance != null && order.distance > 100 && (
        <p className="flex items-center gap-1.5 text-xs text-status-paused">
          <MapPin className="size-3.5" aria-hidden /> {t('detail.distanceWarn', { distance: order.distance })}
        </p>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('col.product')}</TableHead>
            <TableHead className="text-right">{t('col.quantity')}</TableHead>
            <TableHead className="text-right">{t('col.amount')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {order.lines.map((l) => (
            <TableRow key={l.productId}>
              <TableCell className="whitespace-normal">
                <span className="block font-medium">{l.name}</span>
                <span className="text-xs text-muted-foreground">
                  {formatMoney(l.unitPrice, order.currency)} / {l.unit.toLowerCase()}
                </span>
              </TableCell>
              <TableCell className="text-right text-sm whitespace-normal">
                {formatQuantity(l.quantity, { unit: l.unit, packagings: l.packagings ?? [] })}
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatMoney(l.amount, order.currency)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={2}>{t('detail.total')}</TableCell>
            <TableCell className="text-right font-semibold tabular-nums">{formatMoney(order.total, order.currency)}</TableCell>
          </TableRow>
          {order.paidAmount > 0 && order.paidAmount < order.total && order.status !== OrderStatus.Cancelled && (
            <>
              <TableRow>
                <TableCell colSpan={2} className="font-normal">
                  {t('detail.alreadyPaid')}
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(order.paidAmount, order.currency)}</TableCell>
              </TableRow>
              <TableRow>
                <TableCell colSpan={2}>{t('detail.remainingToPay')}</TableCell>
                <TableCell className="text-right font-semibold text-status-paused tabular-nums">
                  {formatMoney(order.due, order.currency)}
                </TableCell>
              </TableRow>
            </>
          )}
        </TableFooter>
      </Table>
      {order.note && (
        <p className="flex items-start gap-2 rounded-lg border p-3 text-sm">
          <StickyNote className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden /> {order.note}
        </p>
      )}
      {vanSales && (
        <Button
          variant="outline"
          className="self-start"
          disabled={receipt}
          onClick={() => {
            setReceipt(true)
            downloadReceipt(order.id, order.reference).finally(() => setReceipt(false))
          }}
        >
          {receipt ? <Loader2 className="animate-spin" aria-hidden /> : <FileDown aria-hidden />} {t('detail.downloadReceipt')}
        </Button>
      )}
      {vanSales && next.includes(OrderStatus.Paid) && (
        <Field orientation="horizontal" className="items-center">
          <FieldLabel htmlFor="pay-method" className="shrink-0">
            {t('detail.collectedIn')}
          </FieldLabel>
          <Select value={method} onValueChange={(v) => v && setMethod(v as PaymentMethod)}>
            <SelectTrigger id="pay-method" size="sm" className="w-48">
              <SelectValue>{(v: string) => t(`common:paymentMethod.${v}`)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {PAYMENT_METHODS.map((m) => (
                <SelectItem key={m} value={m}>
                  {t(`common:paymentMethod.${m}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      {next.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {next
            .filter((s) => s !== OrderStatus.Cancelled)
            .map((s) => (
              <Button key={s} disabled={advance.isPending} onClick={() => advance.mutate(s)}>
                {advance.isPending && advance.variables === s && <Loader2 className="animate-spin" aria-hidden />}
                {t(`action.${s}`)}
              </Button>
            ))}
          {next.includes(OrderStatus.Cancelled) && (
            <Button variant="outline" onClick={onCancel}>
              {isSale ? t('action.cancelSale') : t('action.cancelled')}
            </Button>
          )}
        </div>
      )}
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">{t('detail.history')}</h3>
        <ol className="flex flex-col gap-3 border-l pl-4">
          {order.events.map((e, i) => (
            <li key={i} className="text-sm">
              <p className="font-medium">{orderStatusLabel(e.status, t)}</p>
              {e.comment && <p className="text-muted-foreground">« {e.comment} »</p>}
              <p className="text-xs text-muted-foreground">
                {formatDateTime(e.at)}
                {e.user && ` · ${e.user}`}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

function CancelDialog({ order, open, onOpenChange }: { order: OrderDetail; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useTranslation('orders')
  const [reason, setReason] = useState('')
  const cancel = useApiMutation(() => api.post(`/orders/${order.id}/status`, { status: OrderStatus.Cancelled, comment: reason.trim() }), {
    success: t('toast.cancelled'),
    invalidate: [['orders']],
    onSuccess: () => {
      setReason('')
      onOpenChange(false)
    },
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('cancelOrder.title', { ref: order.reference })}</DialogTitle>
          <DialogDescription>{t('cancelOrder.desc')}</DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="cancel-reason">{t('cancelOrder.reasonLabel')}</FieldLabel>
          <Textarea
            id="cancel-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('cancelOrder.reasonPlaceholder')}
          />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('g.back')}
          </Button>
          <Button variant="destructive" disabled={!reason.trim() || cancel.isPending} onClick={() => cancel.mutate(undefined)}>
            {cancel.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {t('cancelOrder.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Vente annulée : la marchandise revient dans le camion, l'argent reçu est rendu au client. */
function CancelSaleDialog({ order, open, onOpenChange }: { order: OrderDetail; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useTranslation('orders')
  const [reason, setReason] = useState('')
  const cancel = useApiMutation(() => api.post(`/van-sales/sales/${order.id}/cancel`, { reason: reason.trim() }), {
    success: t('toast.saleCancelled'),
    invalidate: [['orders'], ['stock'], ['van-sales']],
    onSuccess: () => {
      setReason('')
      onOpenChange(false)
    },
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('cancelSale.title', { ref: order.reference })}</DialogTitle>
          <DialogDescription>
            {t('cancelSale.descBase', { location: order.locationName ?? t('cancelSale.vanFallback') })}
            {order.paidAmount > 0 && t('cancelSale.descRefund', { amount: formatMoney(order.paidAmount, order.currency) })}.
          </DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="cancel-sale-reason">{t('cancelSale.reasonLabel')}</FieldLabel>
          <Textarea
            id="cancel-sale-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('cancelSale.reasonPlaceholder')}
          />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('g.back')}
          </Button>
          <Button variant="destructive" disabled={!reason.trim() || cancel.isPending} onClick={() => cancel.mutate(undefined)}>
            {cancel.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {t('cancelSale.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
