import {
  BillingCycle,
  Feature,
  InvoiceStatus,
  SubscriptionStatus,
  type PlanCode,
} from '@suivi/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CircleDashed,
  Clock,
  CreditCard,
  FileText,
  Info,
  Minus,
  Plus,
  Receipt,
  Sparkles,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { InvoiceLines } from '@/components/app/invoice-lines'
import { EmptyState, Page, PageHeader, QueryState } from '@/components/app/page'
import { StatusPill } from '@/components/app/status'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, errorCode, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { formatDate } from '@/lib/format'
import { formatMoney, planName } from '@/lib/subscription'
import type { Invoice, Plan, SubscriptionDetails } from '@/lib/types'
import { cn } from '@/lib/utils'

/** Fonctionnalités par formule, dans l'ordre d'affichage (libellés dans common:feature.*). */
const FEATURE_KEYS = [
  'groups',
  'manual_approval',
  'missions',
  'branding',
  'exports',
  'stats',
  'team_leads',
  'audit',
  'payroll',
  'push_notifications',
  'points_of_sale',
  'product_audits',
  'orders',
  'van_sales',
  'photo_ai',
] as const

const STATUS_TONE: Record<SubscriptionStatus, 'active' | 'info' | 'paused' | 'alert' | 'ended'> = {
  trialing: 'info',
  active: 'active',
  past_due: 'paused',
  suspended: 'alert',
  cancelled: 'ended',
}

export function SubscriptionPage() {
  const { t, i18n } = useTranslation('subscription')
  const monthLabel = (month: string) =>
    new Intl.DateTimeFormat(i18n.language, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
      new Date(`${month.slice(0, 7)}-15T12:00:00Z`),
    )
  const planLabel = (code: string) => t(`common:plan.${code}`, { defaultValue: planName(code) })
  const { reload } = useAuth()
  const queryClient = useQueryClient()
  const details = useQuery({
    queryKey: ['subscription'],
    queryFn: async () => (await api.get<SubscriptionDetails>('/subscription')).data,
  })
  const invoices = useQuery({
    queryKey: ['subscription', 'invoices'],
    queryFn: async () => (await api.get<Invoice[]>('/subscription/invoices')).data,
  })
  const [choice, setChoice] = useState<{ plan: Plan; cycle: BillingCycle } | null>(null)
  const [blocking, setBlocking] = useState<string[] | null>(null)
  const [cycleView, setCycleView] = useState<BillingCycle | null>(null)
  const [now] = useState(Date.now)
  const [extra, setExtra] = useState<number | null>(null)
  const [detail, setDetail] = useState<Invoice | 'estimate' | null>(null)
  // Noms des formules du catalogue (y compris celles créées par l'éditeur).
  const plans = new Map((details.data?.plans ?? []).map((p) => [p.code, p.name]))

  const change = useMutation({
    mutationFn: async (input: { planCode?: PlanCode; billingCycle?: BillingCycle; extraAgents?: number }) =>
      (await api.patch<SubscriptionDetails>('/subscription', input)).data,
    onSuccess: async (data) => {
      queryClient.setQueryData(['subscription'], data)
      setChoice(null)
      toast.success(t('toast.updated'))
      // Les fonctionnalités ouvertes changent : le menu et les pages s'adaptent.
      await reload()
    },
    onError: (error) => {
      if (errorCode(error) === 'PLAN_DOWNGRADE_BLOCKED') {
        const body = (error as { response?: { data?: { blocking?: string[] } } }).response?.data
        setBlocking(body?.blocking ?? [])
        setChoice(null)
        return
      }
      toast.error(errorMessage(error))
    },
  })

  const d = details.data
  const sub = d?.subscription
  const cycle = cycleView ?? sub?.billingCycle ?? BillingCycle.Monthly
  const committed = !!sub?.commitmentEndsAt && new Date(sub.commitmentEndsAt).getTime() > now
  const discounted = (amount: number) =>
    cycle === BillingCycle.Annual ? Math.round((amount * (100 - (d?.annualDiscountPercent ?? 0))) / 100) : amount
  const priceFor = (p: Plan) => discounted(p.monthlyPrice)
  // Prix d'un agent en plus : celui des conditions en vigueur (ancien tarif garanti compris).
  const extraPrice = d?.terms.extraAgentPrice ?? d?.plan.extraAgentPrice ?? 0
  const extraTotal = d && extra !== null ? discounted(extra * extraPrice) : 0

  return (
    <Page>
      <PageHeader title={t('page.title')} description={t('page.desc')} />

      <QueryState query={details}>
        {d && sub && (
          <>
            {sub.status === SubscriptionStatus.Suspended && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-lg border border-status-alert/30 bg-status-alert/5 p-4 text-sm text-status-alert"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <div>
                  <p className="font-medium">{t('suspended.title')}</p>
                  <p>{t('suspended.body')}</p>
                </div>
              </div>
            )}

            {d.legacy && (
              <div className="flex items-start gap-3 rounded-lg border border-primary/30 bg-primary/5 p-4 text-sm">
                <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                <div>
                  <p className="font-medium">{t('legacy.title', { date: formatDate(d.legacy.until) })}</p>
                  <p className="text-muted-foreground">
                    {t('legacy.body', {
                      current: formatMoney(d.legacy.current, d.currency),
                      plan: d.plan.name,
                      after: formatMoney(d.legacy.after, d.currency),
                    })}
                  </p>
                </div>
              </div>
            )}

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-lg border bg-card p-4">
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CreditCard className="size-4" aria-hidden /> {t('card.currentPlan')}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-semibold">
                  {d.plan.name}
                  <StatusPill
                    tone={STATUS_TONE[sub.status]}
                    icon={sub.status === SubscriptionStatus.Trialing ? Sparkles : CheckCircle2}
                    label={t(`common:subscriptionStatus.${sub.status}`)}
                  />
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {sub.billingCycle === BillingCycle.Annual
                    ? t('cycle.annualEngaged', { percent: d.annualDiscountPercent })
                    : t('cycle.monthlyNoCommit')}
                  {committed && ` ${t('cycle.until', { date: formatDate(sub.commitmentEndsAt) })}`}
                </p>
                {d.trialDaysLeft !== null && (
                  <p className="mt-2 text-sm text-primary">{t('trial.left', { count: d.trialDaysLeft })}</p>
                )}
              </div>
              <div className="rounded-lg border bg-card p-4">
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Clock className="size-4" aria-hidden /> {t('card.estimateOf', { month: monthLabel(d.estimate.month) })}
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(d.estimate.amount, d.currency)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t('est.base', { amount: formatMoney(d.estimate.basePrice, d.currency) })}
                  {d.estimate.extraAgents > 0 &&
                    ` ${t('est.extraAgents', { count: d.estimate.extraAgents, price: formatMoney(d.estimate.extraAgentPrice, d.currency) })}`}
                  {d.estimate.discountPercent > 0 && ` ${t('est.discount', { percent: d.estimate.discountPercent })}`}
                  {d.estimate.prorataPercent < 100 && ` · ${t('est.prorata', { percent: d.estimate.prorataPercent })}`}
                  {d.estimate.vanCount > 0 && ` ${t('est.vans', { count: d.estimate.vanCount })}`}
                  {d.estimate.photoAiLots > 0 && ` ${t('est.photoLots', { count: d.estimate.photoAiLots })}`}
                  {d.estimate.oneTimeAmount > 0 && ` ${t('est.setup')}`}
                </p>
                <Button size="sm" variant="link" className="mt-1 h-auto px-0" onClick={() => setDetail('estimate')}>
                  {t('est.seeDetail')}
                </Button>
              </div>
              <div className="rounded-lg border bg-card p-4">
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Users className="size-4" aria-hidden /> {t('card.accountsUsed')}
                </p>
                <Quota label={t('quota.agents')} used={d.usage.agents.used} limit={d.usage.agents.limit} />
                <Quota label={t('quota.leads')} used={d.usage.leads.used} limit={d.usage.leads.limit} />
                <p className="mt-2 text-xs text-muted-foreground">
                  {t('accounts.included', { count: d.usage.agents.included })}
                  {d.usage.agents.extra > 0 && ` ${t('accounts.extra', { count: d.usage.agents.extra })}`}
                  {d.trialDaysLeft !== null && ` · ${t('accounts.trialQuota')}`}
                </p>
                <Button size="sm" variant="outline" className="mt-2" onClick={() => setExtra(d.usage.agents.extra)}>
                  <UserPlus aria-hidden /> {t('accounts.addAgents')}
                </Button>
              </div>
              <div className="rounded-lg border bg-card p-4">
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Receipt className="size-4" aria-hidden /> {t('card.toPay')}
                </p>
                <p className={cn('mt-1 text-2xl font-semibold tabular-nums', d.unpaid.count > 0 && 'text-status-paused')}>
                  {formatMoney(d.unpaid.amount, d.currency)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {d.unpaid.count === 0 ? t('unpaid.none') : t('unpaid.count', { count: d.unpaid.count })}
                </p>
              </div>
            </div>

            <section aria-labelledby="plans-title" className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="plans-title" className="font-semibold">
                  {t('plans.title')}
                </h2>
                <div className="inline-flex rounded-lg border bg-card p-0.5" role="group" aria-label={t('cycle.aria')}>
                  {[BillingCycle.Monthly, BillingCycle.Annual].map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={cycle === c}
                      onClick={() => setCycleView(c)}
                      className={cn(
                        'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                        cycle === c ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {c === BillingCycle.Monthly ? t('cycle.monthly') : t('cycle.annualPercent', { percent: d.annualDiscountPercent })}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid gap-3 lg:grid-cols-3">
                {d.plans.map((p) => {
                  const current = p.code === sub.planCode && cycle === sub.billingCycle
                  const blockedByCommitment = committed && cycle === BillingCycle.Monthly
                  return (
                    <div
                      key={p.code}
                      className={cn(
                        'flex flex-col rounded-lg border bg-card p-5',
                        p.code === sub.planCode && 'border-primary ring-1 ring-primary',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-lg font-semibold">{p.name}</h3>
                        {p.code === sub.planCode && <span className="text-xs font-medium text-primary">{t('plan.yourPlan')}</span>}
                      </div>
                      <p className="mt-1 min-h-10 text-sm text-muted-foreground">{p.description}</p>
                      <p className="mt-3">
                        <span className="text-3xl font-semibold tabular-nums">{formatMoney(priceFor(p), d.currency)}</span>
                        <span className="text-sm text-muted-foreground"> {t('plan.perMonth')}</span>
                      </p>
                      {cycle === BillingCycle.Annual && (
                        <p className="text-xs text-muted-foreground line-through">{formatMoney(p.monthlyPrice, d.currency)}</p>
                      )}
                      <p className="mt-2 rounded-md bg-muted px-2.5 py-1.5 text-sm">
                        <strong>
                          {t('plan.includedLeads', { count: p.includedLeads })} · {t('plan.includedAgents', { count: p.includedAgents })}
                        </strong>{' '}
                        {t('plan.includedSuffix')}
                        <span className="block text-xs text-muted-foreground">
                          {t('plan.extraAgentLine', { price: formatMoney(discounted(p.extraAgentPrice), d.currency) })}
                        </span>
                      </p>
                      <PlanOptions plan={p} currency={d.currency} />
                      {p.code === sub.planCode && d.legacy && (
                        <p className="mt-2 text-xs text-primary">
                          {t('plan.legacyNote', {
                            current: formatMoney(d.legacy.current, d.currency),
                            date: formatDate(d.legacy.until),
                          })}
                        </p>
                      )}
                      <ul className="mt-4 flex flex-1 flex-col gap-1.5 text-sm">
                        {(t('common:baseFeatures', { returnObjects: true }) as string[]).map((f) => (
                          <li key={f} className="flex items-start gap-2">
                            <Check className="mt-0.5 size-4 shrink-0 text-status-active" aria-hidden /> {f}
                          </li>
                        ))}
                        {FEATURE_KEYS.map((key) => {
                          const included = p.features.includes(key as never)
                          return (
                            <li key={key} className={cn('flex items-start gap-2', !included && 'text-muted-foreground')}>
                              {included ? (
                                <Check className="mt-0.5 size-4 shrink-0 text-status-active" aria-hidden />
                              ) : (
                                <CircleDashed className="mt-0.5 size-4 shrink-0" aria-hidden />
                              )}
                              <span className={cn(!included && 'line-through decoration-muted-foreground/40')}>
                                {t(`common:feature.${key}`)}
                              </span>
                              <span className="sr-only">{included ? t('plan.included') : t('plan.notIncluded')}</span>
                            </li>
                          )
                        })}
                      </ul>
                      <Button
                        className="mt-5"
                        variant={current ? 'outline' : 'default'}
                        disabled={current || blockedByCommitment || change.isPending}
                        onClick={() => setChoice({ plan: p, cycle })}
                      >
                        {current
                          ? t('plan.current')
                          : blockedByCommitment
                            ? t('plan.commitmentOngoing')
                            : t('plan.choose', { name: p.name })}
                      </Button>
                    </div>
                  )
                })}
              </div>
            </section>
          </>
        )}
      </QueryState>

      <section aria-labelledby="invoices-title" className="flex flex-col gap-3">
        <h2 id="invoices-title" className="font-semibold">
          {t('invoices.title')}
        </h2>
        <QueryState query={invoices}>
          {invoices.data && invoices.data.length === 0 ? (
            <EmptyState icon={FileText} title={t('invoices.emptyTitle')} description={t('invoices.emptyDesc')} />
          ) : (
            <div className="overflow-x-auto rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('invCol.invoice')}</TableHead>
                    <TableHead>{t('invCol.month')}</TableHead>
                    <TableHead>{t('invCol.plan')}</TableHead>
                    <TableHead>{t('invCol.detail')}</TableHead>
                    <TableHead className="text-right">{t('invCol.amount')}</TableHead>
                    <TableHead>{t('invCol.status')}</TableHead>
                    <TableHead>{t('invCol.due')}</TableHead>
                    <TableHead>
                      <span className="sr-only">{t('invCol.detail')}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.data?.map((i) => (
                    <TableRow key={i.id}>
                      <TableCell className="font-mono text-xs">{i.number}</TableCell>
                      <TableCell className="first-letter:uppercase">{monthLabel(i.month)}</TableCell>
                      <TableCell>
                        {plans.get(i.planCode) ?? planLabel(i.planCode)}
                        {i.billingCycle === BillingCycle.Annual && (
                          <span className="text-xs text-muted-foreground"> · {t('inv.annual')}</span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm tabular-nums">
                        {t('inv.base', { amount: formatMoney(i.basePrice, i.currency) })}
                        {i.extraAgents > 0 &&
                          ` ${t('inv.extraInline', { count: i.extraAgents, price: formatMoney(i.extraAgentPrice, i.currency) })}`}
                        <div className="text-xs text-muted-foreground">
                          {[
                            t('inv.agents', { count: i.agents }),
                            i.discountPercent > 0 && t('inv.discount', { percent: i.discountPercent }),
                            i.prorataPercent < 100 && t('inv.prorata', { percent: i.prorataPercent }),
                            i.vanCount > 0 && t('inv.vans', { count: i.vanCount }),
                            i.photoAiLots > 0 && t('inv.photoLots', { count: i.photoAiLots }),
                            i.oneTimeAmount > 0 && t('inv.setup'),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{formatMoney(i.amount, i.currency)}</TableCell>
                      <TableCell>
                        {i.status === InvoiceStatus.Paid ? (
                          <StatusPill tone="active" icon={CheckCircle2} label={t('invStatus.paid')} />
                        ) : i.status === InvoiceStatus.Void ? (
                          <StatusPill tone="ended" icon={XCircle} label={t('invStatus.void')} />
                        ) : new Date(i.dueAt).getTime() < now ? (
                          <StatusPill tone="alert" icon={AlertTriangle} label={t('invStatus.overdue')} />
                        ) : (
                          <StatusPill tone="paused" icon={Clock} label={t('invStatus.toPay')} />
                        )}
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                        {i.paidAt
                          ? t('inv.paidOn', { date: formatDate(i.paidAt) })
                          : t('inv.before', { date: formatDate(i.dueAt) })}
                        {i.paymentReference && <div className="text-xs">{i.paymentReference}</div>}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost" onClick={() => setDetail(i)} aria-label={t('inv.detailAria', { number: i.number })}>
                          {t('inv.detail')}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </QueryState>
        <p className="text-xs text-muted-foreground">{t('invoices.payNote')}</p>
      </section>

      <Dialog open={!!choice} onOpenChange={(o) => !o && setChoice(null)}>
        <DialogContent>
          {choice && d && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {choice.cycle === BillingCycle.Annual
                    ? t('change.titleAnnual', { name: choice.plan.name })
                    : t('change.title', { name: choice.plan.name })}
                </DialogTitle>
                <DialogDescription>
                  {t('change.desc', {
                    price: formatMoney(priceFor(choice.plan), d.currency),
                    leads: t('plan.includedLeads', { count: choice.plan.includedLeads }),
                    agentCount: choice.plan.includedAgents,
                  })}
                  {choice.cycle === BillingCycle.Annual &&
                    sub?.billingCycle !== BillingCycle.Annual &&
                    t('change.annualNote', { percent: d.annualDiscountPercent })}
                </DialogDescription>
                {d.legacy && choice.plan.code !== sub?.planCode && (
                  <p role="alert" className="rounded-md border border-status-paused/30 bg-status-paused/5 p-3 text-sm">
                    {t('change.legacyWarn', { date: formatDate(d.legacy.until) })}
                  </p>
                )}
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setChoice(null)}>
                  {t('common:cancel')}
                </Button>
                <Button
                  disabled={change.isPending}
                  onClick={() => change.mutate({ planCode: choice.plan.code, billingCycle: choice.cycle })}
                >
                  {t('change.confirm')}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={extra !== null} onOpenChange={(o) => !o && setExtra(null)}>
        <DialogContent className="sm:max-w-md">
          {d && extra !== null && (
            <>
              <DialogHeader>
                <DialogTitle>{t('extra.title')}</DialogTitle>
                <DialogDescription>
                  {t('extra.desc', { count: d.usage.agents.included, price: formatMoney(extraPrice, d.currency) })}
                </DialogDescription>
              </DialogHeader>
              <div className="flex items-center justify-center gap-3 py-2">
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t('extra.removeAria')}
                  disabled={extra <= 0}
                  onClick={() => setExtra(extra - 1)}
                >
                  <Minus aria-hidden />
                </Button>
                <Input
                  type="number"
                  min={0}
                  max={1000}
                  aria-label={t('extra.countAria')}
                  className="w-24 text-center text-lg tabular-nums"
                  value={extra}
                  onChange={(e) => setExtra(Math.max(0, Math.min(1000, Number(e.target.value) || 0)))}
                />
                <Button variant="outline" size="icon" aria-label={t('extra.addAria')} onClick={() => setExtra(extra + 1)}>
                  <Plus aria-hidden />
                </Button>
              </div>
              <p className="text-center text-sm text-muted-foreground">
                {t('extra.summary', {
                  total: d.usage.agents.included + extra,
                  amount: formatMoney(extraTotal, d.currency),
                })}
              </p>
              <DialogFooter>
                <Button variant="outline" onClick={() => setExtra(null)}>
                  {t('common:cancel')}
                </Button>
                <Button
                  disabled={change.isPending || extra === d.usage.agents.extra}
                  onClick={() => change.mutate({ extraAgents: extra }, { onSuccess: () => setExtra(null) })}
                >
                  {t('common:save')}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="sm:max-w-md">
          {detail && d && (
            <>
              <DialogHeader>
                <DialogTitle className="first-letter:uppercase">
                  {detail === 'estimate'
                    ? t('detail.estimateTitle', { month: monthLabel(d.estimate.month) })
                    : t('detail.invoiceTitle', { month: monthLabel(detail.month) })}
                </DialogTitle>
                <DialogDescription>
                  {detail === 'estimate'
                    ? t('detail.estimateDesc')
                    : t('detail.invoiceDesc', { number: detail.number, date: formatDate(detail.issuedAt) })}
                </DialogDescription>
              </DialogHeader>
              <InvoiceLines
                bill={detail === 'estimate' ? { ...d.estimate, planCode: sub?.planCode } : detail}
                currency={d.currency}
                totalLabel={detail === 'estimate' ? t('detail.estimateTotal') : t('detail.total')}
                t={t}
              />
            </>
          )}
        </DialogContent>
      </Dialog>


      <Dialog open={!!blocking} onOpenChange={(o) => !o && setBlocking(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('blocking.title')}</DialogTitle>
            <DialogDescription>{t('blocking.desc')}</DialogDescription>
          </DialogHeader>
          <ul className="list-disc pl-5 text-sm">
            {blocking?.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
          <DialogFooter>
            <Button onClick={() => setBlocking(null)}>{t('blocking.ok')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Page>
  )
}

/** Options d'une formule : vente en camion et IA photo, facturées à l'usage. */
function PlanOptions({ plan: p, currency }: { plan: Plan; currency: string }) {
  const { t } = useTranslation('subscription')
  const van = p.features.includes(Feature.VanSales) && p.vanPrice > 0
  const photo = p.features.includes(Feature.PhotoAi) && p.photoAiMonthlyQuota > 0
  if (!van && !photo) return null
  return (
    <ul className="mt-2 flex flex-col gap-1 rounded-md border border-dashed px-2.5 py-1.5 text-xs text-muted-foreground">
      {van && (
        <li>
          {t('options.vanPrefix')} <strong className="text-foreground">{formatMoney(p.vanPrice, currency)}</strong>{' '}
          {t('options.vanSuffix')}
        </li>
      )}
      {photo && (
        <li>
          {t('options.photoPrefix')} <strong className="text-foreground">{t('options.photoBold', { count: p.photoAiMonthlyQuota })}</strong>{' '}
          {t('options.photoSuffix')}
          {p.photoAiExtraPrice > 0 && t('options.photoExtra', { price: formatMoney(p.photoAiExtraPrice, currency) })}
        </li>
      )}
    </ul>
  )
}

function Quota({ label, used, limit }: { label: string; used: number; limit: number }) {
  const { t } = useTranslation('subscription')
  const full = used >= limit
  return (
    <div className="mt-2">
      <div className="flex items-baseline justify-between text-sm">
        <span>{label}</span>
        <span className={cn('font-medium tabular-nums', full && 'text-status-paused')}>
          {used} / {limit}
        </span>
      </div>
      <Progress
        value={limit ? Math.min(100, (used / limit) * 100) : 0}
        className="mt-1 h-1.5"
        aria-label={t('plan.quotaAria', { label, used, limit })}
      />
    </div>
  )
}
