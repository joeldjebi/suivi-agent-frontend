import { MissionStatus } from '@suivi/shared'
import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query'
import { CalendarClock, CircleSlash, Coins, Globe, MapPinned, Plus, Target, User as UserIcon, UsersRound, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { EmptyState, Page, PageHeader, QueryState } from '@/components/app/page'
import { Pagination } from '@/components/app/pagination'
import { SearchInput } from '@/components/app/search-input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MissionStatusPill, StatusPill } from '@/components/app/status'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { api } from '@/lib/api'
import { formatDate, formatNumber, fullName } from '@/lib/format'
import { useAgents, useGroups, useMissionTypes, useZones } from '@/lib/queries'
import type { Mission, Page as PageOf } from '@/lib/types'
import { cn } from '@/lib/utils'
import { MissionFormDialog } from './MissionFormDialog'
import { useOpenFromQuery } from '@/lib/use-open-from-query'

const ALL = 'all'

const STATUS_BAR: Record<MissionStatus, string> = {
  [MissionStatus.Todo]: 'bg-status-ended',
  [MissionStatus.InProgress]: 'bg-primary',
  [MissionStatus.Achieved]: 'bg-status-active',
  [MissionStatus.Failed]: 'bg-status-alert',
}

export function MissionsPage() {
  const { t } = useTranslation('missions')
  const SORT: Record<string, string> = { recent: t('page.sortRecent'), due: t('page.sortDue'), title: t('page.sortTitle') }
  const agents = useAgents()
  const groups = useGroups()
  const types = useMissionTypes(true)
  const [status, setStatus] = useState(ALL)
  const [showInactive, setShowInactive] = useState(false)
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  useOpenFromQuery(() => setFormOpen(true))
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [assignee, setAssignee] = useState(ALL)
  const [typeId, setTypeId] = useState(ALL)
  const [zoneId, setZoneId] = useState(ALL)
  const zones = useZones()
  const [sort, setSort] = useState('recent')

  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(id)
  }, [searchInput])

  const filtersActive = search !== '' || assignee !== ALL || typeId !== ALL || zoneId !== ALL || status !== ALL
  const resetFilters = () => {
    setSearchInput('')
    setSearch('')
    setAssignee(ALL)
    setTypeId(ALL)
    setZoneId(ALL)
    setStatus(ALL)
    setPage(1)
  }
  // « group:<id> » ou « agent:<id> »
  const [assigneeKind, assigneeId] = assignee === ALL ? [null, null] : assignee.split(':')

  const query = useQuery({
    queryKey: ['missions', { status, page, showInactive, search, assignee, typeId, zoneId, sort }],
    queryFn: async () =>
      (
        await api.get<PageOf<Mission>>('/missions', {
          params: {
            status: status === ALL ? undefined : status,
            includeInactive: showInactive || undefined,
            search: search || undefined,
            groupId: assigneeKind === 'group' ? assigneeId : undefined,
            agentId: assigneeKind === 'agent' ? assigneeId : undefined,
            typeId: typeId === ALL ? undefined : typeId,
            zoneId: zoneId === ALL ? undefined : zoneId,
            sort: sort === 'recent' ? undefined : sort,
            page,
            limit: 24,
          },
        })
      ).data,
    placeholderData: keepPreviousData,
  })
  // Compteurs par statut : une requête légère par statut (seul le total est lu).
  const counts = useQueries({
    queries: Object.values(MissionStatus).map((s) => ({
      queryKey: ['missions', 'count', s, showInactive],
      queryFn: async () =>
        (await api.get<PageOf<Mission>>('/missions', { params: { status: s, includeInactive: showInactive || undefined, limit: 1 } })).data
          .total,
    })),
  })
  const items = query.data?.items ?? []
  const pages = query.data ? Math.max(1, Math.ceil(query.data.total / query.data.limit)) : 1

  const assigneeOf = (m: Mission) =>
    m.assigneeAgentId
      ? { icon: UserIcon, label: fullName(agents.data?.find((a) => a.id === m.assigneeAgentId)) }
      : m.assigneeGroupId
        ? { icon: UsersRound, label: groups.data?.find((g) => g.id === m.assigneeGroupId)?.name ?? t('page.groupFallback') }
        : { icon: Globe, label: t('page.openToAll') }

  return (
    <Page>
      <PageHeader
        title={t('page.title')}
        description={t('page.description')}
        actions={
          <Button onClick={() => setFormOpen(true)}>
            <Plus aria-hidden /> {t('page.newMission')}
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4" role="group" aria-label={t('page.filterByStatus')}>
        {Object.values(MissionStatus).map((s, i) => (
          <button
            key={s}
            type="button"
            aria-pressed={status === s}
            onClick={() => {
              setStatus(status === s ? ALL : s)
              setPage(1)
            }}
            className={cn(
              'relative overflow-hidden rounded-lg border bg-card p-3 pl-4 text-left transition-colors hover:bg-muted',
              status === s && 'border-primary ring-2 ring-primary/20',
            )}
          >
            <span className={cn('absolute inset-y-0 left-0 w-1', STATUS_BAR[s])} aria-hidden />
            <span className="block text-2xl leading-tight font-semibold tabular-nums">{counts[i].data ?? '—'}</span>
            <span className="text-sm text-muted-foreground">{t(`common:missionStatus.${s}`)}</span>
          </button>
        ))}
      </div>
      <div className="grid gap-3 rounded-lg border bg-card p-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="mission-search">{t('page.search')}</Label>
          <SearchInput value={searchInput} onChange={setSearchInput} placeholder={t('page.searchPlaceholder')} label={t('page.searchLabel')} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>{t('page.assignedTo')}</Label>
          <Select
            value={assignee}
            onValueChange={(v) => {
              setAssignee(v ?? ALL)
              setPage(1)
            }}
          >
            <SelectTrigger className="w-full" aria-label={t('page.assignedTo')}>
              <SelectValue>
                {(v: string) => {
                  if (v === ALL) return t('page.all')
                  const [kind, id] = v.split(':')
                  return kind === 'group' ? groups.data?.find((g) => g.id === id)?.name : fullName(agents.data?.find((a) => a.id === id))
                }}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('page.all')}</SelectItem>
              {groups.data?.map((g) => (
                <SelectItem key={g.id} value={`group:${g.id}`}>
                  {t('page.groupOption', { name: g.name })}
                </SelectItem>
              ))}
              {agents.data?.map((a) => (
                <SelectItem key={a.id} value={`agent:${a.id}`}>
                  {fullName(a)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>{t('page.type')}</Label>
          <Select
            value={typeId}
            onValueChange={(v) => {
              setTypeId(v ?? ALL)
              setPage(1)
            }}
          >
            <SelectTrigger className="w-full" aria-label={t('page.typeAria')}>
              <SelectValue>{(v: string) => (v === ALL ? t('page.allTypes') : types.data?.find((ty) => ty.id === v)?.name)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('page.allTypes')}</SelectItem>
              {types.data?.map((ty) => (
                <SelectItem key={ty.id} value={ty.id}>
                  {ty.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>{t('page.zone')}</Label>
          <Select
            value={zoneId}
            onValueChange={(v) => {
              setZoneId(v ?? ALL)
              setPage(1)
            }}
          >
            <SelectTrigger className="w-full" aria-label={t('page.zone')}>
              <SelectValue>{(v: string) => (v === ALL ? t('page.allZones') : zones.data?.find((z) => z.id === v)?.name)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('page.allZones')}</SelectItem>
              {zones.data?.map((z) => (
                <SelectItem key={z.id} value={z.id}>
                  {z.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>{t('page.sortBy')}</Label>
          <Select
            value={sort}
            onValueChange={(v) => {
              setSort(v ?? 'recent')
              setPage(1)
            }}
          >
            <SelectTrigger className="w-full" aria-label={t('page.sortBy')}>
              <SelectValue>{(v: string) => SORT[v]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {Object.entries(SORT).map(([k, l]) => (
                <SelectItem key={k} value={k}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <Switch
            size="sm"
            checked={showInactive}
            onCheckedChange={(v) => {
              setShowInactive(v)
              setPage(1)
            }}
          />
          {t('page.showInactive')}
        </label>
        {filtersActive && query.data && (
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            {t('page.count', { count: query.data.total })}
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              <X aria-hidden /> {t('page.clearFilters')}
            </Button>
          </span>
        )}
      </div>

      <QueryState query={query}>
        {items.length === 0 ? (
          <EmptyState icon={Target} title={t('page.empty')} description={filtersActive ? t('page.emptyFiltered') : t('page.emptyNone')} />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {items.map((m) => {
              const who = assigneeOf(m)
              return (
                <Link
                  key={m.id}
                  to={`/missions/${m.id}`}
                  className="flex flex-col gap-3 rounded-lg border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-primary/[0.02] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold text-balance">{m.title}</h2>
                    {m.isActive ? (
                      <MissionStatusPill status={m.status} />
                    ) : (
                      <StatusPill tone="ended" icon={CircleSlash} label={t('page.disabled')} />
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="font-medium tabular-nums">
                        {formatNumber(m.progress.current)} / {formatNumber(m.progress.target)}
                      </span>
                      <span className="text-muted-foreground tabular-nums">{m.progress.percent} %</span>
                    </div>
                    <Progress value={m.progress.percent} aria-label={t('page.progressAria', { percent: m.progress.percent })} />
                    <span className="text-xs text-muted-foreground">{t(`common:progressMethod.${m.progressMethod}`)}</span>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <who.icon className="size-3.5" aria-hidden /> {who.label}
                    </span>
                    {!!m.zones?.length && (
                      <span className="flex items-center gap-1">
                        <MapPinned className="size-3.5" aria-hidden /> {m.zones.map((z) => z.name).join(', ')}
                      </span>
                    )}
                    {m.dueDate && (
                      <span className="flex items-center gap-1">
                        <CalendarClock className="size-3.5" aria-hidden /> {formatDate(m.dueDate)}
                      </span>
                    )}
                    {m.hasOwnPay && (
                      <span className="flex items-center gap-1">
                        <Coins className="size-3.5" aria-hidden /> {t('page.ownPay')}
                      </span>
                    )}
                  </div>
                </Link>
              )
            })}
          </div>
        )}
        {query.data && <Pagination page={page} pages={pages} total={query.data.total} pageSize={query.data.limit} onPage={setPage} />}
      </QueryState>
      <MissionFormDialog open={formOpen} onOpenChange={setFormOpen} />
    </Page>
  )
}
