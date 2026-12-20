import { PayPeriod, Role } from '@suivi/shared'
import { useQuery } from '@tanstack/react-query'
import {
  ChevronDown,
  ChevronRight,
  Calculator,
  CheckCircle2,
  CircleDashed,
  Clock,
  Coins,
  PenLine,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { EmptyState, Page, PageHeader, QueryState } from '@/components/app/page'
import { Pagination } from '@/components/app/pagination'
import { SearchInput } from '@/components/app/search-input'
import { StatusPill } from '@/components/app/status'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate, fullName } from '@/lib/format'
import { usePaged } from '@/lib/pagination'
import { useApiMutation } from '@/lib/queries'
import { formatMoney } from '@/lib/subscription'
import type { PayEstimate, PayGrid, PayRunSummary } from '@/lib/types'
import { cn } from '@/lib/utils'
import { GridDialog } from './GridDialog'
import { RUN_TONE, describeGrid } from './helpers'
import { useOpenFromQuery } from '@/lib/use-open-from-query'

type Tab = 'current' | 'runs' | 'grids' | 'settings'

export function PayrollPage() {
  const { user } = useMe()
  const admin = user.role === Role.Admin
  const [tab, setTab] = useState<Tab>('current')
  const { t } = useTranslation('payroll')
  return (
    <Page>
      <PageHeader title={t('page.title')} description={t('page.description')} />
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList>
          <TabsTrigger value="current">{t('tabs.current')}</TabsTrigger>
          <TabsTrigger value="runs">{t('tabs.runs')}</TabsTrigger>
          {admin && <TabsTrigger value="grids">{t('tabs.grids')}</TabsTrigger>}
          {admin && <TabsTrigger value="settings">{t('tabs.settings')}</TabsTrigger>}
        </TabsList>
      </Tabs>
      {tab === 'current' && <CurrentTab />}
      {tab === 'runs' && <RunsTab admin={admin} />}
      {tab === 'grids' && admin && <GridsTab />}
      {tab === 'settings' && admin && <SettingsTab />}
    </Page>
  )
}

/** Estimation en direct : recalculée à chaque ouverture. */
function CurrentTab() {
  const { t } = useTranslation('payroll')
  const query = useQuery({ queryKey: ['pay', 'current'], queryFn: async () => (await api.get<PayEstimate>('/pay/current')).data })
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const d = query.data
  const needle = search.trim().toLowerCase()
  const rows = useMemo(() => (d?.lines ?? []).filter((l) => !needle || fullName(l.user).toLowerCase().includes(needle)), [d, needle])
  const paged = usePaged(rows, 20)
  const noGrid = (d?.lines ?? []).filter((l) => !l.gridId).length

  return (
    <QueryState query={query}>
      {d && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Kpi icon={Clock} label={t('current.period')} value={d.label} hint={`${formatDate(d.start)} → ${formatDate(d.end)}`} capitalize />
            <Kpi
              icon={Coins}
              label={t('current.total')}
              value={formatMoney(d.total, d.currency)}
              hint={t('current.paidCount', { count: d.lines.filter((l) => l.gross > 0).length })}
            />
            <Kpi
              icon={CircleDashed}
              label={t('current.noGrid')}
              value={String(noGrid)}
              hint={noGrid ? t('current.noGridHint') : t('current.allHaveGrid')}
              tone={noGrid ? 'text-status-paused' : undefined}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={t('current.searchPerson')}
              label={t('current.searchPerson')}
              className="w-full sm:w-72"
            />
            <p className="text-xs text-muted-foreground">{t('current.liveNote')}</p>
          </div>
          {rows.length === 0 ? (
            <EmptyState icon={Wallet} title={t('current.emptyTitle')} description={t('current.emptyDesc')} />
          ) : (
            <div className="overflow-x-auto rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8" />
                    <TableHead>{t('col.person')}</TableHead>
                    <TableHead>{t('col.grid')}</TableHead>
                    <TableHead className="text-right">{t('col.estimate')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paged.items.map((l) => (
                    <Fragment key={l.user.id}>
                      <TableRow>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-expanded={open === l.user.id}
                            aria-label={t('current.detailAria', { name: fullName(l.user) })}
                            disabled={!l.items.length}
                            onClick={() => setOpen(open === l.user.id ? null : l.user.id)}
                          >
                            {open === l.user.id ? <ChevronDown aria-hidden /> : <ChevronRight aria-hidden />}
                          </Button>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{fullName(l.user)}</div>
                          <div className="text-xs text-muted-foreground">
                            {t(l.user.role === Role.TeamLead ? 'common:roles.team_lead' : 'common:roles.agent')}
                          </div>
                        </TableCell>
                        <TableCell>{l.gridName ?? <span className="text-status-paused">{t('current.noGridCell')}</span>}</TableCell>
                        <TableCell className="text-right font-medium tabular-nums">{formatMoney(l.gross, d.currency)}</TableCell>
                      </TableRow>
                      {open === l.user.id && (
                        <TableRow className="bg-muted/40 hover:bg-muted/40">
                          <TableCell />
                          <TableCell colSpan={3}>
                            <ItemsList items={l.items} currency={d.currency} />
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <Pagination page={paged.page} pages={paged.pages} total={paged.total} pageSize={paged.pageSize} onPage={paged.setPage} />
        </>
      )}
    </QueryState>
  )
}

export function ItemsList({
  items,
  currency,
}: {
  items: { code: string; label: string; quantity: number | null; unitAmount: number | null; amount: number }[]
  currency: string
}) {
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {items.map((i) => (
        <li key={i.code} className="flex justify-between gap-4">
          <span>
            {i.label}
            {i.quantity !== null && i.unitAmount !== null && (
              <span className="text-muted-foreground">
                {' '}
                · {i.quantity} × {formatMoney(Math.abs(i.unitAmount), currency)}
              </span>
            )}
          </span>
          <span className={cn('tabular-nums', i.amount < 0 && 'text-status-alert')}>{formatMoney(i.amount, currency)}</span>
        </li>
      ))}
    </ul>
  )
}

function RunsTab({ admin }: { admin: boolean }) {
  const { t } = useTranslation('payroll')
  const runs = useQuery({ queryKey: ['pay', 'runs'], queryFn: async () => (await api.get<PayRunSummary[]>('/pay/runs')).data })
  const [date, setDate] = useState('')
  const create = useApiMutation((d: string) => api.post('/pay/runs', { date: d || undefined }), {
    success: t('toast.runComputed'),
    invalidate: [['pay']],
    onSuccess: () => setDate(''),
  })
  const paged = usePaged(runs.data ?? [], 12)
  return (
    <>
      {admin && (
        <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="run-date">{t('runs.computeLabel')}</Label>
            <Input id="run-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-48" />
          </div>
          <Button disabled={create.isPending} onClick={() => create.mutate(date)}>
            <Calculator aria-hidden /> {date ? t('runs.computeThis') : t('runs.computePrevious')}
          </Button>
          <p className="text-xs text-muted-foreground">{t('runs.autoNote')}</p>
        </div>
      )}
      <QueryState query={runs}>
        {!runs.data?.length ? (
          <EmptyState icon={Wallet} title={t('runs.emptyTitle')} description={t('runs.emptyDesc')} />
        ) : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('runs.colPeriod')}</TableHead>
                  <TableHead>{t('runs.colStatus')}</TableHead>
                  <TableHead className="text-right">{t('runs.colPeople')}</TableHead>
                  <TableHead className="text-right">{t('runs.colTotal')}</TableHead>
                  <TableHead>{t('runs.colTracking')}</TableHead>
                  <TableHead className="w-8" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.items.map((r) => (
                  <TableRow key={r.id} className="relative">
                    <TableCell>
                      <Link
                        to={`/pay/runs/${r.id}`}
                        className="font-medium first-letter:uppercase after:absolute after:inset-0 hover:underline"
                      >
                        {r.label}
                      </Link>
                      <div className="text-xs text-muted-foreground">
                        {formatDate(r.periodStart)} → {formatDate(r.periodEnd)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <StatusPill
                        tone={RUN_TONE[r.status]}
                        icon={r.status === 'paid' ? CheckCircle2 : Clock}
                        label={t(`runStatus.${r.status}`)}
                      />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{r.lines}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatMoney(r.total)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {r.pending > 0 && <div className="text-status-paused">{t('runs.pendingCount', { count: r.pending })}</div>}
                      {r.status !== 'draft' && <div>{t('runs.paidLines', { count: r.paidLines, paid: r.paidLines, total: r.lines })}</div>}
                    </TableCell>
                    <TableCell>
                      <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <Pagination page={paged.page} pages={paged.pages} total={paged.total} pageSize={paged.pageSize} onPage={paged.setPage} />
      </QueryState>
    </>
  )
}

function GridsTab() {
  const { t } = useTranslation('payroll')
  const grids = useQuery({ queryKey: ['pay', 'grids'], queryFn: async () => (await api.get<PayGrid[]>('/pay/grids')).data })
  const [dialog, setDialog] = useState<{ open: boolean; grid?: PayGrid }>({ open: false })
  useOpenFromQuery(() => setDialog({ open: true }))
  const remove = useApiMutation((id: string) => api.delete(`/pay/grids/${id}`), { success: t('toast.gridDeleted'), invalidate: [['pay']] })
  const roleLabel = (r: string) => (r === 'agent' ? t('grids.roleAllAgents') : t('grids.roleAllLeads'))
  return (
    <>
      <div className="flex justify-end">
        <Button onClick={() => setDialog({ open: true })}>
          <Plus aria-hidden /> {t('grids.new')}
        </Button>
      </div>
      <QueryState query={grids}>
        {!grids.data?.length ? (
          <EmptyState icon={Wallet} title={t('grids.emptyTitle')} description={t('grids.emptyDesc')} />
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {grids.data.map((g) => (
              <article
                key={g.id}
                className={cn('flex flex-col gap-3 rounded-lg border bg-card p-4', !g.isActive && 'border-dashed opacity-70')}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-semibold">{g.name}</h2>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {(g.targets.roles ?? []).map((r) => (
                        <Badge key={r} variant="secondary">
                          {roleLabel(r)}
                        </Badge>
                      ))}
                      {(g.targets.groupIds?.length ?? 0) > 0 && (
                        <Badge variant="secondary">{t('grids.groupCount', { count: g.targets.groupIds!.length })}</Badge>
                      )}
                      {(g.targets.userIds?.length ?? 0) > 0 && (
                        <Badge variant="secondary">{t('grids.personCount', { count: g.targets.userIds!.length })}</Badge>
                      )}
                      {!g.isActive && <Badge variant="outline">{t('grids.inactive')}</Badge>}
                    </div>
                  </div>
                  <div className="flex">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t('grids.editAria', { name: g.name })}
                      onClick={() => setDialog({ open: true, grid: g })}
                    >
                      <PenLine aria-hidden />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t('grids.deleteAria', { name: g.name })}
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(g.id)}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                </div>
                <ul className="flex flex-col gap-0.5 text-sm text-muted-foreground">
                  {describeGrid(g.components, t).map((p) => (
                    <li key={p}>• {p}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        )}
      </QueryState>
      <GridDialog open={dialog.open} onOpenChange={(open) => setDialog((d) => ({ ...d, open }))} grid={dialog.grid} />
    </>
  )
}

function SettingsTab() {
  const { t } = useTranslation('payroll')
  const settings = useQuery({
    queryKey: ['pay', 'settings'],
    queryFn: async () => (await api.get<{ period: PayPeriod }>('/pay/settings')).data,
  })
  const save = useApiMutation((period: PayPeriod) => api.patch('/pay/settings', { period }), {
    success: t('toast.periodSaved'),
    invalidate: [['pay']],
  })
  return (
    <QueryState query={settings}>
      {settings.data && (
        <div className="flex max-w-md flex-col gap-2 rounded-lg border bg-card p-4">
          <Label>{t('settings.period')}</Label>
          <Select value={settings.data.period} onValueChange={(v) => v && save.mutate(v as PayPeriod)}>
            <SelectTrigger className="w-full" aria-label={t('settings.period')}>
              <SelectValue>{(v: PayPeriod) => t(`periodKind.${v}`)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {Object.values(PayPeriod).map((p) => (
                <SelectItem key={p} value={p}>
                  {t(`periodKind.${p}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">{t('settings.note')}</p>
        </div>
      )}
    </QueryState>
  )
}

function Kpi({
  icon: Icon,
  label,
  value,
  hint,
  tone,
  capitalize,
}: {
  icon: typeof Coins
  label: string
  value: string
  hint?: string
  tone?: string
  capitalize?: boolean
}) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4" aria-hidden />
        {label}
      </p>
      <p className={cn('mt-1 text-2xl font-semibold tabular-nums', capitalize && 'first-letter:uppercase', tone)}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}
