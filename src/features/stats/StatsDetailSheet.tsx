import { useQuery } from '@tanstack/react-query'
import { AlarmClock, AlertTriangle, CalendarDays, Clock, FileText, Footprints, Filter } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { QueryState } from '@/components/app/page'
import { Pagination } from '@/components/app/pagination'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api } from '@/lib/api'
import { formatDuration, formatNumber, fullName } from '@/lib/format'
import { usePaged } from '@/lib/pagination'
import type { StatsOverview } from '@/lib/types'
import { Chart, Kpi, clock, dayLabel, hours, percent } from './components'

/** Élément dont on veut le détail : un groupe, une zone, un agent ou une journée. */
export interface StatsTarget {
  title: string
  subtitle: string
  from: string
  to: string
  groupId?: string
  agentId?: string
  zoneId?: string
}

/** Statistiques d'un seul élément, sur la même période que la page. */
export function StatsDetailSheet({
  target,
  onClose,
  onApply,
}: {
  target: StatsTarget | null
  onClose: () => void
  /** Filtrer toute la page sur cet élément. */
  onApply?: (target: StatsTarget) => void
}) {
  const { t } = useTranslation('stats')
  const query = useQuery({
    queryKey: ['stats', 'detail', target],
    enabled: !!target,
    queryFn: async () =>
      (
        await api.get<StatsOverview>('/stats/overview', {
          params: { from: target!.from, to: target!.to, groupId: target!.groupId, agentId: target!.agentId, zoneId: target!.zoneId },
        })
      ).data,
  })
  const d = query.data
  const daily = useMemo(() => (d?.daily ?? []).map((x) => ({ label: dayLabel(x.date), hours: hours(x.workedSeconds) })), [d])
  const agents = usePaged(d?.agents ?? [], 8)
  const zones = usePaged(
    (d?.zones ?? []).filter((z) => z.days > 0),
    8,
  )
  const k = d?.kpis

  return (
    <Sheet open={!!target} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{target?.title}</SheetTitle>
          <SheetDescription>{target?.subtitle}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4 pb-6">
          {target && onApply && (target.groupId || target.agentId || target.zoneId) && (
            <Button variant="outline" size="sm" className="w-fit" onClick={() => onApply(target)}>
              <Filter aria-hidden /> {t('sheet.applyFilter')}
            </Button>
          )}
          <QueryState query={query} rows={6}>
            {d && k && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Kpi
                    icon={CalendarDays}
                    label={t('sheet.kpiDays')}
                    value={formatNumber(k.days)}
                    hint={t('activeAgentsCount', { count: k.activeAgents })}
                  />
                  <Kpi
                    icon={Clock}
                    label={t('sheet.kpiWorked')}
                    value={formatDuration(k.workedSeconds)}
                    hint={t('kpiWorkedHint', { value: k.days ? formatDuration(k.workedSeconds / k.days) : '—' })}
                  />
                  <Kpi
                    icon={FileText}
                    label={t('sheet.kpiForms')}
                    value={formatNumber(k.forms)}
                    hint={t('formsRejectedCount', { count: k.formsRejected })}
                  />
                  <Kpi
                    icon={Footprints}
                    label={t('sheet.kpiDistance')}
                    value={`${formatNumber(k.distanceKm)} km`}
                    hint={t('kpiDistanceHint', { value: k.days ? formatNumber(Math.round((k.distanceKm / k.days) * 10) / 10) : 0 })}
                  />
                  <Kpi
                    icon={AlarmClock}
                    label={t('sheet.kpiAvgStart')}
                    value={clock(k.avgStartMinutes)}
                    hint={t('autoClosedCount', { count: k.autoClosedDays })}
                  />
                  <Kpi
                    icon={AlertTriangle}
                    label={t('sheet.kpiOutside')}
                    value={`${formatNumber(percent(k.outsidePositions, k.positions))} %`}
                    hint={t('mockedPositionsCount', { count: k.mockedPositions })}
                  />
                </div>

                {daily.length > 1 && (
                  <section className="rounded-lg border bg-card p-4">
                    <h3 className="mb-2 text-sm font-semibold">{t('sheet.dailyTitle')}</h3>
                    <Chart data={daily} dataKey="hours" name={t('metricHours')} height={200} />
                  </section>
                )}

                {!target?.agentId && d.agents.length > 0 && (
                  <section className="rounded-lg border bg-card">
                    <h3 className="border-b px-4 py-3 text-sm font-semibold">{t('sheet.agentsTitle', { count: d.agents.length })}</h3>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t('sheet.colAgent')}</TableHead>
                          <TableHead className="text-right">{t('sheet.colDays')}</TableHead>
                          <TableHead className="text-right">{t('sheet.colTime')}</TableHead>
                          <TableHead className="text-right">{t('sheet.colForms')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {agents.items.map((a) => (
                          <TableRow key={a.id}>
                            <TableCell className="font-medium">{fullName(a)}</TableCell>
                            <TableCell className="text-right tabular-nums">{a.days}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatDuration(a.workedSeconds)}</TableCell>
                            <TableCell className="text-right tabular-nums">{a.forms}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    <div className="px-4 py-2">
                      <Pagination
                        page={agents.page}
                        pages={agents.pages}
                        total={agents.total}
                        pageSize={agents.pageSize}
                        onPage={agents.setPage}
                      />
                    </div>
                  </section>
                )}

                {!target?.zoneId && zones.total > 0 && (
                  <section className="rounded-lg border bg-card">
                    <h3 className="border-b px-4 py-3 text-sm font-semibold">{t('sheet.zonesTitle', { count: zones.total })}</h3>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t('sheet.colZone')}</TableHead>
                          <TableHead className="text-right">{t('sheet.colDays')}</TableHead>
                          <TableHead className="text-right">{t('sheet.colTime')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {zones.items.map((z) => (
                          <TableRow key={z.id}>
                            <TableCell className="font-medium">{z.name}</TableCell>
                            <TableCell className="text-right tabular-nums">{z.days}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatDuration(z.workedSeconds)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    <div className="px-4 py-2">
                      <Pagination
                        page={zones.page}
                        pages={zones.pages}
                        total={zones.total}
                        pageSize={zones.pageSize}
                        onPage={zones.setPage}
                      />
                    </div>
                  </section>
                )}
              </>
            )}
          </QueryState>
        </div>
      </SheetContent>
    </Sheet>
  )
}
