import { Banknote, HandCoins, Loader2, Smartphone, Wallet } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyState, Page, PageHeader, QueryState } from '@/components/app/page'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api } from '@/lib/api'
import { formatTime } from '@/lib/format'
import { useApiMutation } from '@/lib/queries'
import { formatMoney } from '@/lib/subscription'
import { useCash, type CashRow } from './van-sales'

const todayLocal = () => new Date().toLocaleDateString('sv-SE')

/**
 * Caisse du jour : ce que chaque agent a vendu et encaissé (espèces, mobile money), ce qui
 * reste dû sur ses ventes, et l'argent liquide qu'il doit remettre. Le responsable enregistre
 * chaque remise.
 */
export function CashPage() {
  const { t } = useTranslation('vanSales')
  const [date, setDate] = useState(todayLocal)
  const cash = useCash({ date })
  const [remitting, setRemitting] = useState<CashRow | null>(null)
  const d = cash.data
  const money = (n: number) => formatMoney(n)
  return (
    <Page>
      <PageHeader title={t('page.cashTitle')} description={t('page.cashDesc')} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="cash-day">{t('cash.day')}</Label>
        <Input
          id="cash-day"
          type="date"
          className="w-44"
          value={date}
          max={todayLocal()}
          onChange={(e) => setDate(e.target.value || todayLocal())}
        />
      </div>
      <QueryState query={cash} rows={4}>
        {d &&
          (d.agents.length === 0 ? (
            <EmptyState icon={Wallet} title={t('cash.emptyTitle')} description={t('cash.emptyDesc')} />
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Kpi
                  icon={HandCoins}
                  label={t('cash.kpiSales')}
                  value={money(d.totals.salesAmount)}
                  hint={t('cash.salesCount', { count: d.totals.salesCount })}
                />
                <Kpi icon={Banknote} label={t('cash.kpiCash')} value={money(d.totals.cash)} />
                <Kpi icon={Smartphone} label={t('cash.kpiMobile')} value={money(d.totals.mobileMoney + d.totals.bank)} />
                <Kpi
                  icon={Wallet}
                  label={t('cash.kpiToRemit')}
                  value={money(d.totals.cashBalance)}
                  hint={d.totals.dueOnSales ? t('cash.creditOnSales', { amount: money(d.totals.dueOnSales) }) : undefined}
                  alert={d.totals.cashBalance > 0}
                />
              </div>
              <div className="overflow-x-auto rounded-lg border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('col.agent')}</TableHead>
                      <TableHead className="text-right">{t('col.sales')}</TableHead>
                      <TableHead className="text-right">{t('col.cash')}</TableHead>
                      <TableHead className="text-right">{t('col.mobile')}</TableHead>
                      <TableHead className="text-right">{t('col.credit')}</TableHead>
                      <TableHead className="text-right">{t('col.remitted')}</TableHead>
                      <TableHead className="text-right">{t('col.toRemit')}</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.agents.map((a) => (
                      <TableRow key={a.agentId}>
                        <TableCell>
                          <span className="font-medium">{a.agentName}</span>
                          <span className="block text-xs text-muted-foreground">{a.vanName ?? t('cash.noVan')}</span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {money(a.salesAmount)}
                          <span className="block text-xs text-muted-foreground">{t('cash.salesCount', { count: a.salesCount })}</span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{money(a.cash)}</TableCell>
                        <TableCell className="text-right tabular-nums">{money(a.mobileMoney + a.bank)}</TableCell>
                        <TableCell className="text-right tabular-nums">{money(a.dueOnSales)}</TableCell>
                        <TableCell className="text-right tabular-nums">{money(a.remittedToday)}</TableCell>
                        <TableCell className={`text-right font-semibold tabular-nums ${a.cashBalance > 0 ? 'text-status-paused' : ''}`}>
                          {money(a.cashBalance)}
                        </TableCell>
                        <TableCell className="text-right">
                          {a.cashBalance > 0 && (
                            <Button size="sm" variant="outline" onClick={() => setRemitting(a)}>
                              {t('cash.receive')}
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={8} className="text-xs font-normal text-muted-foreground">
                        {t('cash.footer')}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </div>
              {d.remittances.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h2 className="font-semibold">{t('cash.remittances')}</h2>
                  <ul className="flex flex-col divide-y rounded-lg border bg-card">
                    {d.remittances.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-sm">
                        <span className="font-medium tabular-nums">{money(r.amount)}</span>
                        <span>{d.agents.find((a) => a.agentId === r.agentId)?.agentName}</span>
                        <span className="text-muted-foreground">
                          {t('cash.at', { time: formatTime(r.remittedAt) })}
                          {r.receivedBy && t('cash.receivedBy', { name: r.receivedBy })}
                          {r.note && ` · « ${r.note} »`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          ))}
      </QueryState>
      {remitting && <RemitDialog row={remitting} onClose={() => setRemitting(null)} />}
    </Page>
  )
}

function Kpi({
  icon: Icon,
  label,
  value,
  hint,
  alert,
}: {
  icon: typeof Wallet
  label: string
  value: string
  hint?: string
  alert?: boolean
}) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4 shrink-0" aria-hidden /> {label}
      </p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${alert ? 'text-status-paused' : ''}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

/** Le responsable reçoit l'argent liquide de l'agent. */
function RemitDialog({ row, onClose }: { row: CashRow; onClose: () => void }) {
  const { t } = useTranslation('vanSales')
  const [amount, setAmount] = useState(String(row.cashBalance))
  const [note, setNote] = useState('')
  const value = Number(amount.replace(',', '.'))
  const remit = useApiMutation(
    () => api.post('/van-sales/remittances', { agentId: row.agentId, amount: value, note: note.trim() || undefined }),
    { success: t('remit.success'), invalidate: [['van-sales']], onSuccess: onClose },
  )
  const gap = row.cashBalance - (value || 0)
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('remit.title', { name: row.agentName })}</DialogTitle>
          <DialogDescription>{t('remit.desc')}</DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="remit-amount">{t('remit.amountLabel')}</FieldLabel>
          <Input id="remit-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))} />
          <p className="text-xs text-muted-foreground">
            {t('remit.expected', { amount: formatMoney(row.cashBalance) })}
            {gap > 0 && value > 0 && <span className="text-status-paused"> · {t('remit.remaining', { amount: formatMoney(gap) })}</span>}
          </p>
        </Field>
        <Field>
          <FieldLabel htmlFor="remit-note">{t('field.noteOptional')}</FieldLabel>
          <Input id="remit-note" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common:cancel')}
          </Button>
          <Button disabled={!(value > 0) || value > row.cashBalance || remit.isPending} onClick={() => remit.mutate(undefined)}>
            {remit.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {t('remit.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
