import { DayEndReason, DayStatus } from '@suivi/shared'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, History, Route } from 'lucide-react'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyState, Page, PageHeader, QueryState } from '@/components/app/page'
import { DayStatusPill } from '@/components/app/status'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate, formatDuration, formatTime, formatWorkday, fullName } from '@/lib/format'
import { useAgents, useGroups, useZones } from '@/lib/queries'
import { isInterruption, type Page as PageOf, type WorkDay } from '@/lib/types'
import { TrackDialog } from './TrackDialog'
import { ExportButton } from '@/components/app/export-button'

const ALL = 'all'

export function HistoryPage() {
  const { t } = useTranslation('history')
  const { settings } = useMe()
  const agents = useAgents()
  const groups = useGroups()
  const zones = useZones(true)
  const [agentId, setAgentId] = useState(ALL)
  const [groupId, setGroupId] = useState(ALL)
  const [status, setStatus] = useState(ALL)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [trackDay, setTrackDay] = useState<WorkDay | null>(null)

  const query = useQuery({
    queryKey: ['days', { agentId, groupId, status, from, to, page }],
    queryFn: async () =>
      (
        await api.get<PageOf<WorkDay>>('/days', {
          params: {
            agentId: agentId === ALL ? undefined : agentId,
            groupId: groupId === ALL ? undefined : groupId,
            status: status === ALL ? undefined : status,
            from: from || undefined,
            to: to || undefined,
            page,
            limit: 25,
          },
        })
      ).data,
    placeholderData: keepPreviousData,
  })
  const items = query.data?.items ?? []
  const pages = query.data ? Math.max(1, Math.ceil(query.data.total / query.data.limit)) : 1
  const reset = () => setPage(1)
  const tz = settings.timezone
  // Export : la période filtrée, sinon le mois en cours jusqu'à aujourd'hui.
  const todayIso = new Date().toISOString().slice(0, 10)
  const monthStart = `${todayIso.slice(0, 8)}01`
  const exportFrom = from || (to ? `${to.slice(0, 8)}01` : monthStart)
  const exportTo = to || (from && from > todayIso ? from : todayIso)

  return (
    <Page>
      <PageHeader
        title={t('title')}
        description={t('desc')}
        actions={
          <ExportButton
            path="/exports/days"
            params={{
              from: exportFrom,
              to: exportTo,
              agentId: agentId === ALL ? undefined : agentId,
              groupId: groupId === ALL ? undefined : groupId,
            }}
            description={
              t('exportDesc', { from: formatDate(exportFrom), to: formatDate(exportTo) }) +
              (agentId !== ALL || groupId !== ALL ? t('exportDescFilters') : '')
            }
          />
        }
      />

      <div className="grid gap-3 rounded-lg border bg-card p-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="flex flex-col gap-1.5">
          <Label>{t('filterAgent')}</Label>
          <Select
            value={agentId}
            onValueChange={(v) => {
              setAgentId(v ?? ALL)
              reset()
            }}
          >
            <SelectTrigger className="w-full" aria-label={t('filterAgent')}>
              <SelectValue>{(v: string) => (v === ALL ? t('allAgents') : fullName(agents.data?.find((a) => a.id === v)))}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('allAgents')}</SelectItem>
              {agents.data?.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {fullName(a)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {settings.useGroups && (
          <div className="flex flex-col gap-1.5">
            <Label>{t('filterGroup')}</Label>
            <Select
              value={groupId}
              onValueChange={(v) => {
                setGroupId(v ?? ALL)
                reset()
              }}
            >
              <SelectTrigger className="w-full" aria-label={t('filterGroup')}>
                <SelectValue>{(v: string) => (v === ALL ? t('allGroups') : groups.data?.find((g) => g.id === v)?.name)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t('allGroups')}</SelectItem>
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
          <Label>{t('filterStatus')}</Label>
          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v ?? ALL)
              reset()
            }}
          >
            <SelectTrigger className="w-full" aria-label={t('filterStatus')}>
              <SelectValue>{(v: string) => (v === ALL ? t('allStatuses') : t(`common:dayStatus.${v}`))}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('allStatuses')}</SelectItem>
              {Object.values(DayStatus).map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`common:dayStatus.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="from">{t('from')}</Label>
          <Input
            id="from"
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value)
              reset()
            }}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="to">{t('to')}</Label>
          <Input
            id="to"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(e) => {
              setTo(e.target.value)
              reset()
            }}
          />
        </div>
      </div>

      <QueryState query={query}>
        {items.length === 0 ? (
          <EmptyState icon={History} title={t('empty')} description={t('emptyDesc')} />
        ) : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8">
                    <span className="sr-only">{t('colDetail')}</span>
                  </TableHead>
                  <TableHead>{t('colAgent')}</TableHead>
                  <TableHead>{t('colDate')}</TableHead>
                  <TableHead>{t('colZone')}</TableHead>
                  <TableHead>{t('colStart')}</TableHead>
                  <TableHead>{t('colEnd')}</TableHead>
                  <TableHead className="text-right">{t('colWorked')}</TableHead>
                  <TableHead className="text-right">{t('colPauses')}</TableHead>
                  <TableHead>{t('colStatus')}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t('colTrack')}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((d) => (
                  <Fragment key={d.id}>
                    <TableRow>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-expanded={expanded === d.id}
                          aria-label={t('pausesDetailAria', { count: d.pauses.length })}
                          disabled={!d.pauses.length}
                          onClick={() => setExpanded(expanded === d.id ? null : d.id)}
                        >
                          {expanded === d.id ? <ChevronDown aria-hidden /> : <ChevronRight aria-hidden />}
                        </Button>
                      </TableCell>
                      <TableCell className="font-medium">{fullName(d.agent)}</TableCell>
                      <TableCell>{formatDate(d.workDate)}</TableCell>
                      <TableCell>{zones.data?.find((z) => z.id === d.zoneId)?.name ?? '—'}</TableCell>
                      <TableCell className="tabular-nums">
                        {formatTime(d.startedAt, tz)}
                        {d.pauses.filter(isInterruption).map((p) => (
                          <span key={p.id} className="block text-xs text-muted-foreground">
                            {t('resumedAt', { time: formatTime(p.endedAt, tz) })}
                          </span>
                        ))}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {formatTime(d.endedAt, tz)}
                        {d.endReason === DayEndReason.AutoReset && (
                          <span className="block text-xs text-muted-foreground">{t('autoEnd')}</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatDuration(d.workedSeconds)}
                        {d.targetMinutes ? (
                          <span className="block text-xs text-muted-foreground">
                            {t('workedPercent', {
                              percent: Math.round((d.workedSeconds / 60 / d.targetMinutes) * 100),
                              target: formatWorkday(d.targetMinutes),
                            })}
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {d.pauses.length
                          ? t('pausesSummary', { count: d.pauses.length, duration: formatDuration(d.pausedSeconds) })
                          : '—'}
                      </TableCell>
                      <TableCell>
                        <DayStatusPill status={d.status} />
                      </TableCell>
                      <TableCell>
                        <Button variant="ghost" size="sm" onClick={() => setTrackDay(d)}>
                          <Route aria-hidden /> {t('btnTrack')}
                        </Button>
                      </TableCell>
                    </TableRow>
                    {expanded === d.id && (
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        <TableCell />
                        <TableCell colSpan={9}>
                          <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
                            {d.pauses.map((p) =>
                              isInterruption(p) ? (
                                <li key={p.id} className="tabular-nums">
                                  {t('interruptionDetail', {
                                    start: formatTime(p.startedAt, tz),
                                    end: formatTime(p.endedAt, tz),
                                  })}
                                </li>
                              ) : (
                                <li key={p.id} className="tabular-nums">
                                  {t('pauseDetail', {
                                    n: d.pauses.filter((q) => !isInterruption(q)).indexOf(p) + 1,
                                    start: formatTime(p.startedAt, tz),
                                    end: p.endedAt ? formatTime(p.endedAt, tz) : t('pauseOngoing'),
                                  })}
                                </li>
                              ),
                            )}
                          </ul>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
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
      <TrackDialog day={trackDay} onClose={() => setTrackDay(null)} />
    </Page>
  )
}
