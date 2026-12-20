import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileX,
  Flag,
  LogIn,
  Mail,
  Phone,
  Repeat,
  Target,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { TFunction } from 'i18next'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { PeriodPicker } from '@/components/app/period-picker'
import { EmptyState, Page, QueryState } from '@/components/app/page'
import { StatusPill } from '@/components/app/status'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api } from '@/lib/api'
import { formatDate, formatDateTime, formatPhone, fullName } from '@/lib/format'
import type { LeadTimeline, TeamLeadDetail, TimelineEvent, TimelineType } from '@/lib/types'
import { usePeriod } from '@/lib/period'
import { cn } from '@/lib/utils'
import { daysSince, formatResponse, leadAlerts, responseTone } from './helpers'
import { LeadActions } from './lead-actions'
import { LeadAvatar } from './shared'

const PAGE_SIZE = 30

/** Filtres du fil : chaque puce regroupe un ou plusieurs types d'actions. */
const FILTERS: { key: string; labelKey: string; types: TimelineType[] }[] = [
  {
    key: 'zones',
    labelKey: 'leads.filterZones',
    types: ['zone.approved', 'zone.rejected', 'zone.unanswered'],
  },
  { key: 'reassign', labelKey: 'leads.filterReassign', types: ['zone.reassigned'] },
  {
    key: 'forms',
    labelKey: 'leads.filterForms',
    types: ['submission.rejected'],
  },
  {
    key: 'missions',
    labelKey: 'leads.filterMissions',
    types: ['mission.created', 'mission.result'],
  },
  { key: 'logins', labelKey: 'leads.filterLogins', types: ['login'] },
]

const EVENT: Record<TimelineType, { icon: LucideIcon; tone: string }> = {
  login: { icon: LogIn, tone: 'bg-muted text-muted-foreground' },
  'zone.approved': {
    icon: CheckCircle2,
    tone: 'bg-status-active/10 text-status-active',
  },
  'zone.rejected': {
    icon: Ban,
    tone: 'bg-status-paused/10 text-status-paused',
  },
  'zone.reassigned': { icon: Repeat, tone: 'bg-primary/10 text-primary' },
  'zone.unanswered': {
    icon: AlertTriangle,
    tone: 'bg-status-alert/10 text-status-alert',
  },
  'submission.rejected': {
    icon: FileX,
    tone: 'bg-status-paused/10 text-status-paused',
  },
  'mission.created': { icon: Target, tone: 'bg-primary/10 text-primary' },
  'mission.result': { icon: Flag, tone: 'bg-primary/10 text-primary' },
}

/** Phrase lisible pour une action. */
function describe(e: TimelineEvent, t: TFunction<'teams'>): string {
  const agent = e.agent?.name ?? t('leads.evUnknownAgent')
  switch (e.type) {
    case 'login':
      return t('leads.evLogin')
    case 'zone.approved':
      return t('leads.evZoneApproved', { zone: e.zone, agent })
    case 'zone.rejected':
      return t('leads.evZoneRejected', { zone: e.zone, agent })
    case 'zone.reassigned':
      return t('leads.evZoneReassigned', { zone: e.zone, agent })
    case 'zone.unanswered':
      return t('leads.evZoneUnanswered', { zone: e.zone, agent })
    case 'submission.rejected':
      return t('leads.evSubmissionRejected', { agent })
    case 'mission.created':
      return t('leads.evMissionCreated', { title: e.mission?.title })
    case 'mission.result':
      return t('leads.evMissionResult', { title: e.mission?.title })
  }
}

export function TeamLeadDetailPage() {
  const { t } = useTranslation('teams')
  const { id } = useParams<{ id: string }>()
  const period = usePeriod()
  const [filters, setFilters] = useState<string[]>([])
  const [pages, setPages] = useState(1)

  const detail = useQuery({
    queryKey: ['team-leads', id, period.from, period.to],
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<TeamLeadDetail>(`/team-leads/${id}`, {
          params: { from: period.from, to: period.to },
        })
      ).data,
  })
  const types = FILTERS.filter((f) => filters.includes(f.key)).flatMap((f) => f.types)
  const timeline = useQuery({
    queryKey: ['team-leads', id, 'timeline', period.from, period.to, types, pages],
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<LeadTimeline>(`/team-leads/${id}/timeline`, {
          params: {
            from: period.from,
            to: period.to,
            types: types.length ? types.join(',') : undefined,
            limit: PAGE_SIZE * pages,
          },
        })
      ).data,
  })
  const toggleFilter = (key: string) => {
    setPages(1)
    setFilters((f) => (f.includes(key) ? f.filter((k) => k !== key) : [...f, key]))
  }

  const lead = detail.data?.lead
  const backSearch = period.search ? `?${period.search}` : ''

  return (
    <Page>
      <Link
        to={`/team-leads${backSearch}`}
        className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> {t('leads.detailBack')}
      </Link>
      <QueryState query={detail}>
        {lead && (
          <>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-center gap-4">
                <LeadAvatar lead={lead} className="size-14 text-lg" />
                <div className="min-w-0">
                  <h1 className="text-xl font-semibold tracking-tight">{fullName(lead)}</h1>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="size-3.5" aria-hidden /> {lead.email}
                    </span>
                    {lead.phone && (
                      <a href={`tel:${lead.phone}`} className="inline-flex items-center gap-1 hover:text-foreground">
                        <Phone className="size-3.5" aria-hidden /> {formatPhone(lead.phone)}
                      </a>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {lead.groups.map((g) => (
                      <Badge key={g.id} variant="secondary">
                        {g.name}
                      </Badge>
                    ))}
                    {!lead.isActive && <StatusPill tone="ended" icon={Ban} label={t('leads.detailDisabledPill')} />}
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-start gap-3 sm:items-end">
                <LeadActions lead={lead} variant="buttons" />
                <PeriodPicker period={period} />
              </div>
            </div>

            {leadAlerts(lead, t).length > 0 && (
              <div
                role="status"
                className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-status-alert/30 bg-status-alert/5 px-4 py-3 text-sm text-status-alert"
              >
                <AlertTriangle className="size-4" aria-hidden />
                {leadAlerts(lead, t).join(' · ')}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Kpi
                icon={Clock}
                label={t('leads.kpiReactivity')}
                value={formatResponse(lead.avgResponseSeconds)}
                valueClass={responseTone(lead.avgResponseSeconds)}
                lines={[
                  t('leads.kpiReactivityLine1', { decided: lead.requestsDecided, received: lead.requestsReceived }),
                  t('leads.kpiReactivityLine2', { count: lead.requestsRejected, pending: lead.requestsPending }),
                ]}
              />
              <Kpi
                icon={AlertTriangle}
                label={t('leads.kpiUnansweredDetail')}
                value={String(lead.requestsUnanswered)}
                valueClass={lead.requestsUnanswered ? 'text-status-alert' : undefined}
                lines={[t('leads.kpiUnansweredLine1'), t('leads.kpiUnansweredLine2')]}
              />
              <Kpi
                icon={ClipboardCheck}
                label={t('leads.kpiSupervision')}
                value={String(lead.formsRejected)}
                lines={[
                  t('leads.kpiFormsRejected', { count: lead.formsRejected }),
                  t('leads.kpiMissReassign', { miss: lead.missionsCreated, reass: lead.reassignments }),
                ]}
              />
              <Kpi
                icon={LogIn}
                label={t('leads.kpiPresence')}
                value={t('leads.kpiPresenceValue', { count: lead.loginDays })}
                valueClass={(daysSince(lead.lastLoginAt) ?? 99) >= 3 ? 'text-status-paused' : undefined}
                lines={[
                  t('leads.kpiPresenceLine1', { count: lead.loginDays }),
                  lead.lastLoginAt ? t('leads.kpiLastLogin', { date: formatDateTime(lead.lastLoginAt) }) : t('leads.kpiNeverLogin'),
                ]}
              />
            </div>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
              <section aria-labelledby="timeline-title" className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="timeline-title" className="font-semibold">
                    {t('leads.timelineTitle')}
                    {timeline.data && <span className="ml-2 text-sm font-normal text-muted-foreground">{timeline.data.total}</span>}
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2" role="group" aria-label={t('leads.timelineTypesAria')}>
                  {FILTERS.map((f) => (
                    <Button
                      key={f.key}
                      size="sm"
                      variant={filters.includes(f.key) ? 'default' : 'outline'}
                      aria-pressed={filters.includes(f.key)}
                      onClick={() => toggleFilter(f.key)}
                      className="rounded-full"
                    >
                      {t(f.labelKey)}
                    </Button>
                  ))}
                  {filters.length > 0 && (
                    <Button size="sm" variant="ghost" onClick={() => setFilters([])}>
                      {t('leads.timelineShowAll')}
                    </Button>
                  )}
                </div>
                <QueryState query={timeline}>
                  {timeline.data && timeline.data.items.length === 0 ? (
                    <EmptyState icon={Clock} title={t('leads.timelineEmpty')} />
                  ) : (
                    <ol className="flex flex-col rounded-lg border bg-card">
                      {timeline.data?.items.map((e, i) => {
                        const { icon: Icon, tone } = EVENT[e.type]
                        return (
                          <li key={`${e.type}-${e.at}-${i}`} className="flex gap-3 border-b px-4 py-3 last:border-b-0">
                            <span className={cn('mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full', tone)}>
                              <Icon className="size-4" aria-hidden />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm">
                                {describe(e, t)}
                                {e.responseSeconds !== null && (
                                  <span className={cn('ml-1 text-xs font-medium', responseTone(e.responseSeconds))}>
                                    {t('leads.timelineInTime', { time: formatResponse(e.responseSeconds) })}
                                  </span>
                                )}
                              </p>
                              {(e.detail || (e.type === 'submission.rejected' && e.mission)) && (
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                  {e.type === 'submission.rejected' && e.mission ? `${e.mission.title} — ` : ''}
                                  {e.type === 'mission.created' && e.detail ? t('leads.timelineForGroup', { group: e.detail }) : e.detail}
                                </p>
                              )}
                            </div>
                            <time dateTime={e.at} className="shrink-0 text-xs text-muted-foreground tabular-nums">
                              {formatDateTime(e.at)}
                            </time>
                          </li>
                        )
                      })}
                    </ol>
                  )}
                  {timeline.data && timeline.data.items.length < timeline.data.total && (
                    <Button variant="outline" className="self-center" disabled={timeline.isFetching} onClick={() => setPages((p) => p + 1)}>
                      {t('leads.timelineShowMore', { count: timeline.data.total - timeline.data.items.length })}
                    </Button>
                  )}
                </QueryState>
              </section>

              <section aria-labelledby="team-title" className="flex flex-col gap-3">
                <h2 id="team-title" className="flex items-center gap-2 font-semibold">
                  <Users className="size-4" aria-hidden /> {t('leads.teamTitle')}
                  <span className="text-sm font-normal text-muted-foreground">
                    {t('leads.teamStats', { active: lead.teamActiveAgents, agents: lead.agents, days: lead.teamDays })}
                  </span>
                </h2>
                {(detail.data?.agents ?? []).length === 0 ? (
                  <EmptyState icon={Users} title={t('leads.teamEmpty')} description={t('leads.teamEmptyDesc')} />
                ) : (
                  <div className="overflow-hidden rounded-lg border bg-card">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t('leads.teamColAgent')}</TableHead>
                          <TableHead className="text-right">{t('leads.teamColDays')}</TableHead>
                          <TableHead>{t('leads.teamColLastDay')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {(detail.data?.agents ?? []).map((a) => (
                          <TableRow key={a.id}>
                            <TableCell>
                              <div className="font-medium">{fullName(a)}</div>
                              {lead.groups.length > 1 && <div className="text-xs text-muted-foreground">{a.groupName}</div>}
                            </TableCell>
                            <TableCell className={cn('text-right tabular-nums', a.days === 0 && 'text-status-paused')}>{a.days}</TableCell>
                            <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                              {a.lastDay ? formatDate(a.lastDay) : '—'}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </QueryState>
    </Page>
  )
}

function Kpi({
  icon: Icon,
  label,
  value,
  lines,
  valueClass,
}: {
  icon: LucideIcon
  label: string
  value: string
  lines: string[]
  valueClass?: string
}) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4" aria-hidden />
        {label}
      </p>
      <p className={cn('mt-1 text-3xl font-semibold tabular-nums', valueClass)}>{value}</p>
      {lines.map((l) => (
        <p key={l} className="text-xs text-muted-foreground">
          {l}
        </p>
      ))}
    </div>
  )
}
