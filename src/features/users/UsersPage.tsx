import { Role } from '@suivi/shared'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  CircleSlash,
  Hourglass,
  MoreHorizontal,
  PenLine,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  UserCog,
  UserMinus,
  UserX,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { impactLabels, RemoveDialog } from '@/components/app/remove-dialog'
import { EmptyState, Page, PageHeader, QueryState } from '@/components/app/page'
import { StatusPill } from '@/components/app/status'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate, formatPhone, formatRelative, fullName } from '@/lib/format'
import { useApiMutation, useGroups } from '@/lib/queries'
import type { Page as PageOf, User, UserStats } from '@/lib/types'
import { cn } from '@/lib/utils'
import { UserFormDialog } from './UserFormDialog'
import { useOpenFromQuery } from '@/lib/use-open-from-query'

const ALL = 'all'
const NO_GROUP = 'none'

export function UsersPage() {
  const { t } = useTranslation('users')
  const me = useMe()
  const isAdmin = me.user.role === Role.Admin
  const roleLabel: Record<Role, string> = {
    [Role.Admin]: t('common:roles.admin'),
    [Role.TeamLead]: t('common:roles.team_lead'),
    [Role.Agent]: t('common:roles.agent'),
  }
  const STATUS: Record<string, string> = {
    [ALL]: t('filters.statusAll'),
    active: t('filters.statusActive'),
    inactive: t('filters.statusInactive'),
    probation: t('filters.statusProbation'),
  }
  const ACTIVITY: Record<string, string> = {
    [ALL]: t('filters.activityAll'),
    working: t('filters.activityWorking'),
    never: t('filters.activityNever'),
    idle30: t('filters.activityIdle30'),
  }
  const SORT: Record<string, string> = {
    name: t('filters.sortName'),
    recent: t('filters.sortRecent'),
    lastDay: t('filters.sortLastDay'),
  }
  const groups = useGroups()
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [role, setRole] = useState<string>(ALL)
  const [groupId, setGroupId] = useState<string>(ALL)
  const [status, setStatus] = useState<string>(ALL)
  const [activity, setActivity] = useState<string>(ALL)
  const [sort, setSort] = useState<string>('name')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<User | undefined>()
  const [formOpen, setFormOpen] = useState(false)
  const [newRole, setNewRole] = useState<Role>(Role.Agent)
  // Lien « Ajouter un agent / un chef d'équipe » : formulaire ouvert sur ce rôle.
  useOpenFromQuery((role) => {
    setNewRole(role === Role.TeamLead ? Role.TeamLead : Role.Agent)
    setEditing(undefined)
    setFormOpen(true)
  })
  const [removing, setRemoving] = useState<User | null>(null)

  useEffect(() => {
    const id = setTimeout(() => {
      setDebounced(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(id)
  }, [search])

  const filtersActive = debounced !== '' || role !== ALL || groupId !== ALL || status !== ALL || activity !== ALL
  const resetFilters = () => {
    setSearch('')
    setDebounced('')
    setRole(ALL)
    setGroupId(ALL)
    setStatus(ALL)
    setActivity(ALL)
    setPage(1)
  }
  /** Un clic sur un chiffre applique le filtre correspondant. */
  const applyQuick = (next: { role?: string; status?: string; activity?: string; groupId?: string }) => {
    resetFilters()
    if (next.role) setRole(next.role)
    if (next.status) setStatus(next.status)
    if (next.activity) setActivity(next.activity)
    if (next.groupId) setGroupId(next.groupId)
  }

  const stats = useQuery({
    queryKey: ['users', 'stats'],
    queryFn: async () => (await api.get<UserStats>('/users/stats')).data,
  })
  const query = useQuery({
    queryKey: ['users', { search: debounced, role, groupId, status, activity, sort, page }],
    queryFn: async () =>
      (
        await api.get<PageOf<User>>('/users', {
          params: {
            search: debounced || undefined,
            role: role === ALL ? undefined : role,
            groupId: groupId === ALL || groupId === NO_GROUP ? undefined : groupId,
            withoutGroup: groupId === NO_GROUP || undefined,
            status: status === ALL ? undefined : status,
            activity: activity === ALL ? undefined : activity,
            sort: sort === 'name' ? undefined : sort,
            page,
            limit: 25,
          },
        })
      ).data,
    placeholderData: keepPreviousData,
  })

  const reactivate = useApiMutation((id: string) => api.patch(`/users/${id}`, { isActive: true }), {
    success: t('reactivated'),
    invalidate: [['users']],
  })

  const groupName = (id: string | null) => groups.data?.find((g) => g.id === id)?.name ?? '—'
  const items = query.data?.items ?? []
  const pages = query.data ? Math.max(1, Math.ceil(query.data.total / query.data.limit)) : 1
  const s = stats.data
  const set = (setter: (v: string) => void) => (v: string | null) => {
    setter(v ?? ALL)
    setPage(1)
  }

  return (
    <Page>
      <PageHeader
        title={t('title')}
        description={isAdmin ? t('descAdmin') : t('descLead')}
        actions={
          isAdmin && (
            <Button
              onClick={() => {
                setEditing(undefined)
                setFormOpen(true)
              }}
            >
              <Plus aria-hidden /> {t('newUser')}
            </Button>
          )
        }
      />

      {s && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Stat
            icon={Users}
            label={t('stats.agents')}
            value={s.agents}
            hint={
              s.quota
                ? `${t('stats.quotaActive', { used: s.quota.agents.used, limit: s.quota.agents.limit })} · ${t('stats.leads', { count: s.quota.leads.limit })}`
                : isAdmin
                  ? `${t('stats.leads', { count: s.teamLeads })} · ${t('stats.admins', { count: s.admins })}`
                  : undefined
            }
            onClick={() => applyQuick({ role: Role.Agent })}
          />
          <Stat
            icon={ShieldCheck}
            label={t('stats.working')}
            value={s.working}
            tone="text-status-active"
            hint={t('stats.createdThisMonth', { count: s.createdThisMonth })}
            onClick={() => applyQuick({ activity: 'working' })}
          />
          <Stat
            icon={UserMinus}
            label={t('stats.idle30')}
            value={s.idle30 + s.never}
            tone={s.idle30 + s.never ? 'text-status-paused' : undefined}
            hint={t('stats.neverHint', { count: s.never })}
            onClick={() => applyQuick({ activity: s.never && !s.idle30 ? 'never' : 'idle30' })}
          />
          {me.settings.useGroups && (
            <Stat
              icon={UserCog}
              label={t('stats.withoutGroup')}
              value={s.withoutGroup}
              tone={s.withoutGroup ? 'text-status-alert' : undefined}
              hint={t('stats.withoutGroupHint')}
              onClick={() => applyQuick({ groupId: NO_GROUP })}
            />
          )}
          <Stat
            icon={CircleSlash}
            label={t('stats.inactive')}
            value={s.inactive}
            hint={t('stats.probationHint', { count: s.probation })}
            onClick={() => applyQuick({ status: 'inactive' })}
          />
        </div>
      )}

      <div className="grid gap-3 rounded-lg border bg-card p-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <div className="flex flex-col gap-1.5 xl:col-span-2">
          <Label htmlFor="user-search">{t('filters.search')}</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              id="user-search"
              type="search"
              placeholder={t('filters.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>
        </div>
        {isAdmin && (
          <FilterSelect label={t('filters.role')} value={role} onChange={set(setRole)} options={{ [ALL]: t('filters.allRoles'), ...roleLabel }} />
        )}
        {me.settings.useGroups && (
          <FilterSelect
            label={t('filters.group')}
            value={groupId}
            onChange={set(setGroupId)}
            options={{
              [ALL]: t('filters.allGroups'),
              [NO_GROUP]: t('filters.noGroup'),
              ...Object.fromEntries((groups.data ?? []).map((g) => [g.id, g.name])),
            }}
          />
        )}
        <FilterSelect label={t('filters.status')} value={status} onChange={set(setStatus)} options={STATUS} />
        <FilterSelect label={t('filters.activity')} value={activity} onChange={set(setActivity)} options={ACTIVITY} />
        <FilterSelect label={t('filters.sortBy')} value={sort} onChange={(v) => setSort(v ?? 'name')} options={SORT} />
      </div>

      {filtersActive && query.data && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{t('results', { count: query.data.total })}</span>
          <Button variant="ghost" size="sm" onClick={resetFilters}>
            <X aria-hidden /> {t('clearFilters')}
          </Button>
        </div>
      )}

      <QueryState query={query}>
        {items.length === 0 ? (
          <EmptyState
            icon={Users}
            title={t('empty')}
            description={filtersActive ? t('emptyFiltered') : undefined}
            action={
              filtersActive ? (
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  {t('clearFilters')}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className={cn('overflow-x-auto rounded-lg border bg-card', query.isPlaceholderData && 'opacity-60')}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('table.name')}</TableHead>
                  <TableHead>{t('table.phone')}</TableHead>
                  <TableHead>{t('table.role')}</TableHead>
                  {me.settings.useGroups && <TableHead>{t('table.group')}</TableHead>}
                  <TableHead>{t('table.activity')}</TableHead>
                  <TableHead>{t('table.lastLogin')}</TableHead>
                  <TableHead>{t('table.status')}</TableHead>
                  {isAdmin && (
                    <TableHead className="w-12">
                      <span className="sr-only">{t('table.actions')}</span>
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((u) => (
                  <TableRow key={u.id} className={u.isActive ? undefined : 'text-muted-foreground'}>
                    <TableCell>
                      <div className="font-medium">{fullName(u)}</div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                    </TableCell>
                    <TableCell className="tabular-nums whitespace-nowrap">{formatPhone(u.phone)}</TableCell>
                    <TableCell>{roleLabel[u.role]}</TableCell>
                    {me.settings.useGroups && (
                      <TableCell>
                        {u.role === Role.Agent ? (
                          u.groupId ? (
                            groupName(u.groupId)
                          ) : (
                            <span className="text-status-alert">{t('noGroupCell')}</span>
                          )
                        ) : (
                          '—'
                        )}
                      </TableCell>
                    )}
                    <TableCell className="whitespace-nowrap">
                      {u.role !== Role.Agent ? (
                        <span className="text-muted-foreground">—</span>
                      ) : u.working ? (
                        <StatusPill tone="active" icon={ShieldCheck} label={t('onDuty')} />
                      ) : u.lastDay ? (
                        <>
                          <div>{t('lastDay', { date: formatDate(u.lastDay) })}</div>
                          <div className="text-xs text-muted-foreground">{t('days30', { count: u.days30 ?? 0 })}</div>
                        </>
                      ) : (
                        <span className="text-status-paused">{t('neverWorked')}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                      {u.lastLoginAt ? formatRelative(u.lastLoginAt) : t('neverLogin')}
                    </TableCell>
                    <TableCell>
                      <span className="flex flex-wrap gap-1">
                        {!u.isActive && <StatusPill tone="ended" icon={CircleSlash} label={t('deactivated')} />}
                        {u.onProbation && <StatusPill tone="paused" icon={Hourglass} label={t('probationPill')} />}
                        {u.isActive && !u.onProbation && <span className="text-sm text-muted-foreground">{t('active')}</span>}
                      </span>
                      <div className="mt-0.5 text-xs text-muted-foreground">{t('createdOn', { date: formatDate(u.createdAt) })}</div>
                    </TableCell>
                    {isAdmin && (
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={<Button variant="ghost" size="icon-sm" aria-label={t('actionsFor', { name: fullName(u) })} />}
                          >
                            <MoreHorizontal aria-hidden />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() => {
                                setEditing(u)
                                setFormOpen(true)
                              }}
                            >
                              <PenLine aria-hidden /> {t('edit')}
                            </DropdownMenuItem>
                            {!u.isActive && (
                              <DropdownMenuItem disabled={reactivate.isPending} onClick={() => reactivate.mutate(u.id)}>
                                <UserCheck aria-hidden /> {t('reactivate')}
                              </DropdownMenuItem>
                            )}
                            {u.id !== me.user.id && (
                              <DropdownMenuItem variant="destructive" onClick={() => setRemoving(u)}>
                                <UserX aria-hidden /> {u.isActive ? t('removeActive') : t('removePermanent')}
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-end gap-2 text-sm">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              {t('prev')}
            </Button>
            <span className="tabular-nums text-muted-foreground">{t('pageOf', { page, pages })}</span>
            <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              {t('next')}
            </Button>
          </div>
        )}
      </QueryState>

      <UserFormDialog open={formOpen} onOpenChange={setFormOpen} user={editing} defaultRole={newRole} />
      <RemoveDialog
        target={removing && { name: fullName(removing), isActive: removing.isActive }}
        onOpenChange={(o) => !o && setRemoving(null)}
        config={
          removing && {
            noun: t('remove.noun'),
            url: `/users/${removing.id}`,
            deactivateLabel: t('remove.deactivateLabel'),
            deactivateEffect: t('remove.deactivateEffect'),
            impactLabels: impactLabels(t).user,
            invalidate: [['users'], ['groups'], ['live']],
          }
        }
      />
    </Page>
  )
}

function Stat({
  icon: Icon,
  label,
  value,
  hint,
  tone,
  onClick,
}: {
  icon: LucideIcon
  label: string
  value: number
  hint?: string
  tone?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg border bg-card p-4 text-left transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <span className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4" aria-hidden />
        {label}
      </span>
      <span className={cn('mt-1 block text-3xl font-semibold tabular-nums', tone)}>{value}</span>
      {hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}
    </button>
  )
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (v: string | null) => void
  options: Record<string, string>
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full" aria-label={label}>
          <SelectValue>{(v: string) => options[v]}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {Object.entries(options).map(([k, l]) => (
            <SelectItem key={k} value={k}>
              {l}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
