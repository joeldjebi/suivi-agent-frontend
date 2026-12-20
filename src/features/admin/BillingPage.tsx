import { Feature } from '@suivi/shared'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Receipt,
  Search,
  UserX,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { EmptyState, Page, PageHeader, QueryState } from '@/components/app/page'
import { StatusPill } from '@/components/app/status'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDuration, formatNumber, formatPhone, fullName } from '@/lib/format'
import { useGroups, useZones } from '@/lib/queries'
import { useFeature } from '@/lib/subscription'
import type { ActiveAgents, BillingAgent } from '@/lib/types'
import { cn } from '@/lib/utils'
import { csvCell } from '@/lib/csv'

const ALL = 'all'
const MIN_DAYS = [1, 5, 10, 15, 20] as const

type SortKey = 'name' | 'days' | 'worked' | 'forms' | 'lastDay'
type Sort = { key: SortKey; desc: boolean }

const sorters: Record<SortKey, (a: BillingAgent, b: BillingAgent) => number> = {
  name: (a, b) => a.lastName.localeCompare(b.lastName, 'fr') || a.firstName.localeCompare(b.firstName, 'fr'),
  days: (a, b) => a.days - b.days,
  worked: (a, b) => a.workedSeconds - b.workedSeconds,
  forms: (a, b) => a.forms - b.forms,
  lastDay: (a, b) => a.lastDay.localeCompare(b.lastDay),
}

/** Export pour la comptabilité : séparateur « ; » et BOM pour Excel en français. */
function exportCsv(data: ActiveAgents, rows: BillingAgent[], t: TFunction<'subscription'>) {
  const header = [
    t('csv.lastName'),
    t('csv.firstName'),
    t('csv.phone'),
    t('csv.email'),
    t('csv.group'),
    t('csv.account'),
    t('csv.days'),
    t('csv.workedHours'),
    t('csv.avgPerDay'),
    t('csv.firstDay'),
    t('csv.lastDay'),
    t('csv.mainZone'),
    t('csv.zones'),
    t('csv.forms'),
    t('csv.rejectedForms'),
    t('csv.autoClosed'),
  ]
  const hours = (s: number) => (s / 3600).toFixed(2).replace('.', ',')
  const lines = rows.map((a) =>
    [
      a.lastName,
      a.firstName,
      a.phone ?? '',
      a.email,
      a.groupName ?? '',
      a.isActive ? t('csv.accountActive') : t('csv.accountInactive'),
      a.days,
      hours(a.workedSeconds),
      hours(a.workedSeconds / a.days),
      a.firstDay,
      a.lastDay,
      a.mainZone ?? '',
      a.zones,
      a.forms,
      a.rejectedForms,
      a.autoClosedDays,
    ]
      .map((v) => csvCell(v))
      .join(';'),
  )
  const blob = new Blob([`﻿${[header.join(';'), ...lines].join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${t('csv.filename', { month: data.month })}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

export function BillingPage() {
  const { t, i18n } = useTranslation('subscription')
  const shortDay = (day: string) =>
    new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`))
  const monthLabel = (month: string) =>
    new Intl.DateTimeFormat(i18n.language, { month: 'long', year: 'numeric' }).format(new Date(`${month}-15T12:00:00Z`))
  const { settings } = useMe()
  const canExport = useFeature(Feature.Exports)
  const groups = useGroups(true)
  const zones = useZones(true)
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7))
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [groupId, setGroupId] = useState(ALL)
  const [zoneId, setZoneId] = useState(ALL)
  const [account, setAccount] = useState(ALL)
  const [minDays, setMinDays] = useState('1')
  const [sort, setSort] = useState<Sort>({ key: 'name', desc: false })

  // Recherche envoyée après une courte pause de frappe.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  const filtersActive = search !== '' || groupId !== ALL || zoneId !== ALL || account !== ALL || minDays !== '1'
  const resetFilters = () => {
    setSearchInput('')
    setSearch('')
    setGroupId(ALL)
    setZoneId(ALL)
    setAccount(ALL)
    setMinDays('1')
  }

  const query = useQuery({
    queryKey: ['billing', { month, search, groupId, zoneId, account, minDays }],
    enabled: /^\d{4}-\d{2}$/.test(month),
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<ActiveAgents>('/billing/active-agents', {
          params: {
            month,
            search: search || undefined,
            groupId: groupId === ALL ? undefined : groupId,
            zoneId: zoneId === ALL ? undefined : zoneId,
            account: account === ALL ? undefined : account,
            minDays: minDays === '1' ? undefined : Number(minDays),
          },
        })
      ).data,
  })
  const data = query.data
  const rows = useMemo(() => {
    const list = [...(data?.agents ?? [])].sort(sorters[sort.key])
    return sort.desc ? list.reverse() : list
  }, [data, sort])
  const maxDays = Math.max(1, ...rows.map((a) => a.days))

  const toggleSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== 'name' }))

  return (
    <Page>
      <PageHeader
        title={t('billing.title')}
        description={t('billing.desc')}
        actions={
          <Button
            variant="outline"
            disabled={!data || rows.length === 0 || !canExport}
            title={canExport ? undefined : t('billing.exportTooltip')}
            onClick={() => data && exportCsv(data, rows, t)}
          >
            <Download aria-hidden /> {t('billing.exportBtn')}
          </Button>
        }
      />

      <div className="grid gap-3 rounded-lg border bg-card p-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[11rem_minmax(0,1.4fr)_repeat(4,minmax(0,1fr))]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="month">{t('bFilter.month')}</Label>
          <Input id="month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5 lg:col-span-2 xl:col-span-1">
          <Label htmlFor="billing-search">{t('bFilter.search')}</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              id="billing-search"
              type="search"
              placeholder={t('bFilter.searchPlaceholder')}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-8"
            />
          </div>
        </div>
        {settings.useGroups && (
          <div className="flex flex-col gap-1.5">
            <Label>{t('bFilter.group')}</Label>
            <Select value={groupId} onValueChange={(v) => setGroupId(v ?? ALL)}>
              <SelectTrigger className="w-full" aria-label={t('bFilter.group')}>
                <SelectValue>{(v: string) => (v === ALL ? t('bFilter.allGroups') : groups.data?.find((g) => g.id === v)?.name)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t('bFilter.allGroups')}</SelectItem>
                {groups.data?.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <Label>{t('bFilter.zone')}</Label>
          <Select value={zoneId} onValueChange={(v) => setZoneId(v ?? ALL)}>
            <SelectTrigger className="w-full" aria-label={t('bFilter.zone')}>
              <SelectValue>{(v: string) => (v === ALL ? t('bFilter.allZones') : zones.data?.find((z) => z.id === v)?.name)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('bFilter.allZones')}</SelectItem>
              {zones.data?.map((z) => (
                <SelectItem key={z.id} value={z.id}>
                  {z.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>{t('bFilter.account')}</Label>
          <Select value={account} onValueChange={(v) => setAccount(v ?? ALL)}>
            <SelectTrigger className="w-full" aria-label={t('bFilter.account')}>
              <SelectValue>
                {(v: string) =>
                  ({ [ALL]: t('bFilter.allAccounts'), active: t('bFilter.accountActive'), inactive: t('bFilter.accountInactive') })[v]
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('bFilter.allAccounts')}</SelectItem>
              <SelectItem value="active">{t('bFilter.accountActive')}</SelectItem>
              <SelectItem value="inactive">{t('bFilter.accountInactive')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>{t('bFilter.days')}</Label>
          <Select value={minDays} onValueChange={(v) => setMinDays(v ?? '1')}>
            <SelectTrigger className="w-full" aria-label={t('bFilter.daysMinAria')}>
              <SelectValue>{(v: string) => (v === '1' ? t('bFilter.allDays') : t('bFilter.daysAndMore', { count: Number(v) }))}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {MIN_DAYS.map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n === 1 ? t('bFilter.allDays') : t('bFilter.daysAndMore', { count: n })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <QueryState query={query}>
        {data && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Kpi
                icon={Receipt}
                label={t('bKpi.activeAgents')}
                sub={monthLabel(data.month)}
                value={formatNumber(data.activeAgents)}
                hint={<Trend current={data.activeAgents} previous={data.previous.activeAgents} month={data.previous.month} />}
              />
              <Kpi
                icon={CalendarDays}
                label={t('bKpi.workedDays')}
                value={formatNumber(data.shown.days)}
                hint={data.shown.agents ? t('bKpi.perAgent', { value: formatNumber(data.shown.days / data.shown.agents) }) : undefined}
              />
              <Kpi
                icon={Clock}
                label={t('bKpi.workedTime')}
                value={formatDuration(data.shown.workedSeconds)}
                hint={data.shown.days ? t('bKpi.perDay', { value: formatDuration(data.shown.workedSeconds / data.shown.days) }) : undefined}
              />
              <Kpi
                icon={FileText}
                label={t('bKpi.formsSent')}
                value={formatNumber(data.shown.forms)}
                hint={data.shown.days ? t('bKpi.perDay', { value: formatNumber(data.shown.forms / data.shown.days) }) : undefined}
              />
            </div>

            {filtersActive && (
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <Users className="size-4" aria-hidden />
                <span>
                  {t('billing.shown', { count: data.shown.agents })} {t('billing.activeOf', { count: data.activeAgents })}
                </span>
                <Button variant="ghost" size="sm" onClick={resetFilters}>
                  <X aria-hidden /> {t('billing.clearFilters')}
                </Button>
              </div>
            )}

            {rows.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title={filtersActive ? t('bEmpty.noMatch') : t('bEmpty.noActive')}
                description={filtersActive ? t('bEmpty.modifyFilters') : undefined}
                action={
                  filtersActive ? (
                    <Button variant="outline" size="sm" onClick={resetFilters}>
                      {t('billing.clearFilters')}
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className={cn('overflow-x-auto rounded-lg border bg-card', query.isPlaceholderData && 'opacity-60')}>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <SortHead label={t('bCol.agent')} sortKey="name" sort={sort} onSort={toggleSort} />
                      <TableHead>{t('bCol.phone')}</TableHead>
                      {settings.useGroups && <TableHead>{t('bCol.group')}</TableHead>}
                      <TableHead>{t('bCol.mainZone')}</TableHead>
                      <SortHead label={t('bCol.days')} sortKey="days" sort={sort} onSort={toggleSort} align="right" />
                      <SortHead label={t('bCol.workedTime')} sortKey="worked" sort={sort} onSort={toggleSort} align="right" />
                      <SortHead label={t('bCol.period')} sortKey="lastDay" sort={sort} onSort={toggleSort} />
                      <SortHead label={t('bCol.forms')} sortKey="forms" sort={sort} onSort={toggleSort} align="right" />
                      <TableHead>{t('bCol.account')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell>
                          <div className="font-medium">{fullName(a)}</div>
                          <div className="text-xs text-muted-foreground">{a.email}</div>
                        </TableCell>
                        <TableCell className="tabular-nums whitespace-nowrap">
                          {a.phone ? (
                            <a className="hover:underline" href={`tel:${a.phone}`}>
                              {formatPhone(a.phone)}
                            </a>
                          ) : (
                            '—'
                          )}
                        </TableCell>
                        {settings.useGroups && <TableCell>{a.groupName ?? '—'}</TableCell>}
                        <TableCell>
                          {a.mainZone ?? '—'}
                          {a.zones > 1 && (
                            <span className="block text-xs text-muted-foreground">{t('bRow.otherZones', { count: a.zones - 1 })}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-muted sm:block" aria-hidden>
                              <div className="h-full rounded-full bg-primary" style={{ width: `${(a.days / maxDays) * 100}%` }} />
                            </div>
                            <span className="w-6 font-medium tabular-nums">{a.days}</span>
                          </div>
                          {a.autoClosedDays > 0 && (
                            <Tooltip>
                              <TooltipTrigger
                                render={
                                  <span className="mt-0.5 inline-flex items-center gap-1 text-xs text-status-paused">
                                    <AlertTriangle className="size-3" aria-hidden />
                                    {t('bRow.autoEnd', { count: a.autoClosedDays })}
                                  </span>
                                }
                              />
                              <TooltipContent>{t('bRow.autoEndTooltip')}</TooltipContent>
                            </Tooltip>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          <div className="font-medium">{formatDuration(a.workedSeconds)}</div>
                          <div className="text-xs text-muted-foreground">{t('bRow.perDay', { value: formatDuration(a.workedSeconds / a.days) })}</div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <div className="tabular-nums">
                            {a.firstDay === a.lastDay ? shortDay(a.firstDay) : `${shortDay(a.firstDay)} → ${shortDay(a.lastDay)}`}
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          <div className="font-medium">{a.forms}</div>
                          {a.rejectedForms > 0 && (
                            <div className="text-xs text-status-alert">{t('bRow.rejected', { count: a.rejectedForms })}</div>
                          )}
                        </TableCell>
                        <TableCell>
                          {a.isActive ? (
                            <StatusPill tone="active" icon={CheckCircle2} label={t('bStatus.active')} />
                          ) : (
                            <StatusPill tone="ended" icon={UserX} label={t('bStatus.inactive')} />
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </>
        )}
      </QueryState>
    </Page>
  )
}

function Kpi({ icon: Icon, label, sub, value, hint }: { icon: LucideIcon; label: string; sub?: string; value: string; hint?: ReactNode }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4 shrink-0" aria-hidden />
        <span className="truncate">{label}</span>
        {sub && <span className="ml-auto shrink-0 text-xs">{sub}</span>}
      </p>
      <p className="mt-1 text-3xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

/** Évolution du nombre d'agents actifs par rapport au mois précédent. */
function Trend({ current, previous, month }: { current: number; previous: number; month: string }) {
  const { t, i18n } = useTranslation('subscription')
  const diff = current - previous
  const name = new Intl.DateTimeFormat(i18n.language, { month: 'long' }).format(new Date(`${month}-15T12:00:00Z`))
  if (diff === 0) return <>{t('trend.stable', { month: name })}</>
  return (
    <span className={diff > 0 ? 'text-status-active' : 'text-status-alert'}>
      {t('trend.diff', { sign: diff > 0 ? '+' : '', diff, month: name, previous })}
    </span>
  )
}

function SortHead({
  label,
  sortKey,
  sort,
  onSort,
  align = 'left',
}: {
  label: string
  sortKey: SortKey
  sort: Sort
  onSort: (key: SortKey) => void
  align?: 'left' | 'right'
}) {
  const active = sort.key === sortKey
  const Icon = !active ? ArrowUpDown : sort.desc ? ArrowDown : ArrowUp
  return (
    <TableHead
      aria-sort={active ? (sort.desc ? 'descending' : 'ascending') : 'none'}
      className={align === 'right' ? 'text-right' : undefined}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          'inline-flex items-center gap-1 rounded-sm font-medium hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
          align === 'right' && 'flex-row-reverse',
          active ? 'text-foreground' : 'text-muted-foreground',
        )}
      >
        {label}
        <Icon className={cn('size-3.5', !active && 'opacity-50')} aria-hidden />
      </button>
    </TableHead>
  )
}
