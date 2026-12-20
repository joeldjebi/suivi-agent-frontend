import { Feature, PaymentMethod, Role } from '@suivi/shared'
import { HandCoins, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate } from '@/lib/format'
import { useApiMutation } from '@/lib/queries'
import { formatMoney, useFeature } from '@/lib/subscription'
import { PAYMENT_METHODS, useOutletBalance, type OutletBalance } from './van-sales'

const amountOf = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'))

/**
 * Fiche d'un point de vente (vente en camionnette) : ce qu'il doit, son plafond de crédit
 * (réglé par l'administrateur), ses ventes à régler, et l'encaissement d'un paiement.
 */
export function OutletCredit({ outletId }: { outletId: string }) {
  const { t } = useTranslation('vanSales')
  const enabled = useFeature(Feature.VanSales)
  const { user } = useMe()
  const balance = useOutletBalance(outletId, enabled)
  const [paying, setPaying] = useState(false)
  const [limit, setLimit] = useState<string | null>(null)
  const saveLimit = useApiMutation((value: number | null) => api.put(`/van-sales/outlets/${outletId}/credit-limit`, { limit: value }), {
    success: t('toastCredit.limitSaved'),
    invalidate: [['van-sales', 'balance', outletId]],
    onSuccess: () => setLimit(null),
  })
  if (!enabled || !balance.data) return null
  const b = balance.data
  const isAdmin = user.role === Role.Admin
  return (
    <section className="flex flex-col gap-2" aria-label={t('credit.aria')}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{t('credit.title')}</h3>
        {user.role !== Role.Agent && b.outstanding > 0 && (
          <Button size="sm" variant="outline" onClick={() => setPaying(true)}>
            <HandCoins aria-hidden /> {t('credit.collect')}
          </Button>
        )}
      </div>
      <dl className="grid grid-cols-3 gap-2 rounded-lg border p-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">{t('credit.owes')}</dt>
          <dd className={`font-semibold tabular-nums ${b.outstanding > 0 ? 'text-status-paused' : ''}`}>{formatMoney(b.outstanding)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{t('credit.limit')}</dt>
          <dd className="font-medium tabular-nums">{b.creditLimit == null ? t('credit.noCredit') : formatMoney(b.creditLimit)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{t('credit.possible')}</dt>
          <dd className="font-medium tabular-nums">{b.creditLimit == null ? '—' : formatMoney(b.available)}</dd>
        </div>
        {b.advance > 0 && (
          <p className="col-span-3 text-xs text-muted-foreground">{t('credit.advance', { amount: formatMoney(b.advance) })}</p>
        )}
      </dl>
      {isAdmin &&
        (limit == null ? (
          <Button
            size="sm"
            variant="ghost"
            className="self-start"
            onClick={() => setLimit(b.creditLimit == null ? '' : String(b.creditLimit))}
          >
            {b.creditLimit == null ? t('credit.allowCredit') : t('credit.editLimit')}
          </Button>
        ) : (
          <div className="flex flex-wrap items-end gap-2">
            <Field className="w-44">
              <FieldLabel htmlFor={`limit-${outletId}`}>{t('credit.limitLabel')}</FieldLabel>
              <Input
                id={`limit-${outletId}`}
                inputMode="numeric"
                value={limit}
                onChange={(e) => setLimit(e.target.value.replace(/[^\d]/g, ''))}
                placeholder={t('credit.limitPlaceholder')}
              />
            </Field>
            <Button size="sm" disabled={limit === '' || saveLimit.isPending} onClick={() => saveLimit.mutate(amountOf(limit))}>
              {t('common:save')}
            </Button>
            {b.creditLimit != null && (
              <Button size="sm" variant="outline" disabled={saveLimit.isPending} onClick={() => saveLimit.mutate(null)}>
                {t('credit.removeCredit')}
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setLimit(null)}>
              {t('common:cancel')}
            </Button>
          </div>
        ))}
      {b.dues.length > 0 && (
        <ul className="flex flex-col divide-y rounded-lg border text-sm">
          {b.dues.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-2 px-3 py-2">
              <span>
                {d.reference}
                <span className="block text-xs text-muted-foreground">
                  {formatDate(d.takenAt)} · {t('credit.total', { amount: formatMoney(d.total) })}
                </span>
              </span>
              <span className="font-medium text-status-paused tabular-nums">{t('credit.remaining', { amount: formatMoney(d.due) })}</span>
            </li>
          ))}
        </ul>
      )}
      {paying && <PaymentDialog balance={b} onClose={() => setPaying(false)} />}
    </section>
  )
}

/** Paiement reçu du client : il règle ses ventes dues, les plus anciennes d'abord. */
function PaymentDialog({ balance, onClose }: { balance: OutletBalance; onClose: () => void }) {
  const { t } = useTranslation('vanSales')
  const [amount, setAmount] = useState(String(balance.outstanding))
  const [method, setMethod] = useState<PaymentMethod>(PaymentMethod.Cash)
  const value = amountOf(amount)
  const pay = useApiMutation(
    () => api.post('/van-sales/payments', { clientId: crypto.randomUUID(), outletId: balance.outletId, amount: value, method }),
    { success: t('pay.success'), invalidate: [['van-sales'], ['orders']], onSuccess: onClose },
  )
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('pay.title', { name: balance.outletName })}</DialogTitle>
          <DialogDescription>{t('pay.desc', { amount: formatMoney(balance.outstanding) })}</DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="payment-amount">{t('pay.amountLabel')}</FieldLabel>
          <Input
            id="payment-amount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="payment-method">{t('pay.method')}</FieldLabel>
          <Select value={method} onValueChange={(v) => v && setMethod(v as PaymentMethod)}>
            <SelectTrigger id="payment-method" className="w-full">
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
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common:cancel')}
          </Button>
          <Button disabled={!(value > 0) || value > balance.outstanding || pay.isPending} onClick={() => pay.mutate(undefined)}>
            {pay.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {t('pay.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
