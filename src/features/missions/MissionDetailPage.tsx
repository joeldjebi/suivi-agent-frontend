import { FieldType, MissionStatus, ProgressMethod, SubmissionStatus, VisitMode } from '@suivi/shared'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  ArchiveRestore,
  ArrowLeft,
  Ban,
  CalendarClock,
  Check,
  CircleSlash,
  FileText,
  Loader2,
  MapPinOff,
  Pencil,
  Trash2,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { impactLabels, RemoveDialog } from '@/components/app/remove-dialog'
import { EmptyState, Page, PageHeader, QueryState } from '@/components/app/page'
import { Pagination } from '@/components/app/pagination'
import { SearchInput } from '@/components/app/search-input'
import { MissionStatusPill, StatusPill } from '@/components/app/status'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate, formatDateTime, formatNumber, fullName } from '@/lib/format'
import { usePaged } from '@/lib/pagination'
import { useAgents, useApiMutation, useGroups } from '@/lib/queries'
import type { MissionDetail, Submission } from '@/lib/types'
import { MissionEditDialog } from './MissionEditDialog'
import { MissionPayCard } from './MissionPayCard'
import { MissionVisitsPanel } from './MissionVisitsPanel'
import { ReadingsCell } from './ReadingsCell'
import { SubmissionPhoto } from './SubmissionPhoto'
import { ExportButton } from '@/components/app/export-button'
import type { MissionField, ProductReadings } from '@suivi/shared'

function displayValue(field: MissionField, value: unknown, yes: string, no: string): string {
  if (value === undefined || value === null || value === '') return '—'
  if (field.type === FieldType.Boolean) return value ? yes : no
  if (field.type === FieldType.Number) return formatNumber(Number(value))
  if (field.type === FieldType.Date) return formatDate(String(value))
  if (Array.isArray(value)) return value.map(String).join(', ')
  return typeof value === 'object' ? '—' : String(value)
}

const ALL = 'all'

export function MissionDetailPage() {
  const { t } = useTranslation('missions')
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { settings } = useMe()
  const agents = useAgents()
  const groups = useGroups()
  const [rejecting, setRejecting] = useState<Submission | null>(null)
  const [reason, setReason] = useState('')
  const [removing, setRemoving] = useState(false)
  const [editing, setEditing] = useState(false)
  // Filtres des formulaires reçus (agent, statut, période côté serveur ; texte côté navigateur).
  const [agentFilter, setAgentFilter] = useState(ALL)
  const [statusFilter, setStatusFilter] = useState(ALL)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [text, setText] = useState('')

  const mission = useQuery({
    queryKey: ['missions', id],
    queryFn: async () => (await api.get<MissionDetail>(`/missions/${id}`)).data,
  })
  const submissions = useQuery({
    queryKey: ['missions', id, 'submissions', { agentFilter, statusFilter, from, to }],
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<Submission[]>(`/missions/${id}/submissions`, {
          params: {
            agentId: agentFilter === ALL ? undefined : agentFilter,
            status: statusFilter === ALL ? undefined : statusFilter,
            from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
            to: to ? new Date(new Date(`${to}T00:00:00`).getTime() + 86400_000).toISOString() : undefined,
          },
        })
      ).data,
  })
  const needle = text.trim().toLowerCase()
  const filtered = useMemo(
    () =>
      (submissions.data ?? []).filter(
        (s) => !needle || `${fullName(s.agent)} ${s.outletName ?? ''} ${Object.values(s.data).join(' ')}`.toLowerCase().includes(needle),
      ),
    [submissions.data, needle],
  )
  const paged = usePaged(filtered, 20)
  const visits = mission.data?.progressMethod === ProgressMethod.Outlets
  const filtersActive = agentFilter !== ALL || statusFilter !== ALL || from !== '' || to !== '' || needle !== ''
  const resetFilters = () => {
    setAgentFilter(ALL)
    setStatusFilter(ALL)
    setFrom('')
    setTo('')
    setText('')
  }

  const reject = useApiMutation(() => api.post(`/submissions/${rejecting!.id}/reject`, { reason: reason.trim() }), {
    success: t('detail.rejectedToast'),
    invalidate: [['missions']],
    onSuccess: () => {
      setRejecting(null)
      setReason('')
    },
  })
  const setResult = useApiMutation((achieved: boolean) => api.post(`/missions/${id}/result`, { achieved }), {
    success: t('detail.resultSaved'),
    invalidate: [['missions']],
  })
  const reactivate = useApiMutation(() => api.patch(`/missions/${id}`, { isActive: true }), {
    success: t('detail.reactivated'),
    invalidate: [['missions']],
  })

  const m = mission.data
  const assignee = m?.assigneeAgentId
    ? fullName(agents.data?.find((a) => a.id === m.assigneeAgentId))
    : groups.data?.find((g) => g.id === m?.assigneeGroupId)?.name

  return (
    <Page>
      <Link to="/missions" className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> {t('detail.back')}
      </Link>
      <QueryState query={mission}>
        {m && (
          <>
            <PageHeader
              title={m.title}
              description={[
                m.type.name,
                m.assigneeAgentId
                  ? t('detail.agent', { name: assignee ?? '—' })
                  : m.assigneeGroupId
                    ? t('detail.group', { name: assignee ?? '—' })
                    : t('detail.openToAll'),
                m.zones?.length ? t('detail.zones', { names: m.zones.map((z) => z.name).join(', ') }) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              actions={
                m.isActive ? (
                  <>
                    <Button variant="outline" onClick={() => setRemoving(true)}>
                      <Trash2 aria-hidden /> {t('detail.deactivateOrDelete')}
                    </Button>
                    <Button onClick={() => setEditing(true)}>
                      <Pencil aria-hidden /> {t('detail.edit')}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button variant="outline" onClick={() => setRemoving(true)}>
                      <Trash2 aria-hidden /> {t('detail.delete')}
                    </Button>
                    <Button disabled={reactivate.isPending} onClick={() => reactivate.mutate(undefined)}>
                      <ArchiveRestore aria-hidden /> {t('detail.reactivate')}
                    </Button>
                  </>
                )
              }
            />
            {!m.isActive && (
              <p
                role="status"
                className="flex items-center gap-2 rounded-lg border border-dashed bg-muted/50 p-3 text-sm text-muted-foreground"
              >
                <CircleSlash className="size-4" aria-hidden />
                {t('detail.disabledNotice')}
              </p>
            )}
            <div className="grid gap-3 lg:grid-cols-3">
              <section className="flex flex-col gap-3 rounded-lg border bg-card p-4 lg:col-span-2" aria-label={t('detail.progressRegion')}>
                <div className="flex items-center justify-between gap-2">
                  <MissionStatusPill status={m.status} />
                  {m.dueDate && (
                    <span className="flex items-center gap-1 text-sm text-muted-foreground">
                      <CalendarClock className="size-4" aria-hidden /> {t('detail.dueDate', { date: formatDate(m.dueDate) })}
                    </span>
                  )}
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-semibold tabular-nums">{formatNumber(m.progress.current)}</span>
                  <span className="text-muted-foreground tabular-nums">/ {formatNumber(m.progress.target)}</span>
                  <span className="ml-auto text-lg font-medium tabular-nums">{m.progress.percent} %</span>
                </div>
                <Progress value={m.progress.percent} aria-label={t('page.progressAria', { percent: m.progress.percent })} />
                <p className="text-sm text-muted-foreground">
                  {m.progressMethod === ProgressMethod.FieldSum
                    ? t('detail.progressMethodSum', {
                        method: t(`common:progressMethod.${m.progressMethod}`),
                        field: m.type.fields.find((f) => f.key === m.sumFieldKey)?.label ?? m.sumFieldKey,
                      })
                    : t(`common:progressMethod.${m.progressMethod}`)}
                </p>
                {m.description && <p className="rounded-md bg-muted p-3 text-sm">{m.description}</p>}
                {m.progressMethod === ProgressMethod.Manual && (
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={setResult.isPending || m.status === MissionStatus.Achieved} onClick={() => setResult.mutate(true)}>
                      <Check aria-hidden /> {t('detail.manualAchieved')}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={setResult.isPending || m.status === MissionStatus.Failed}
                      onClick={() => setResult.mutate(false)}
                    >
                      <X aria-hidden /> {t('detail.manualFailed')}
                    </Button>
                  </div>
                )}
              </section>
              <div className="flex flex-col gap-3">
                <section className="flex flex-col gap-2 rounded-lg border bg-card p-4" aria-label={t('detail.contributions')}>
                  <h2 className="text-sm font-semibold">{t('detail.contributions')}</h2>
                  {m.contributions.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {m.assigneeAgentId ? t('detail.individualMission') : t('detail.noContribution')}
                    </p>
                  ) : (
                    <ol className="flex flex-col gap-2">
                      {m.contributions.map((c) => (
                        <li key={c.agentId} className="flex flex-col gap-1">
                          <div className="flex justify-between text-sm">
                            <span>{fullName(c)}</span>
                            <span className="font-medium tabular-nums">{formatNumber(c.value)}</span>
                          </div>
                          <Progress
                            value={Math.min(100, (c.value / m.progress.target) * 100)}
                            className="h-1.5"
                            aria-label={t('detail.contributionAria', { name: fullName(c) })}
                          />
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
                <MissionPayCard mission={m} />
              </div>
            </div>

            {m.progressMethod === ProgressMethod.Outlets && (
              <MissionVisitsPanel missionId={m.id} zoneIds={(m.zones ?? []).map((z) => z.id)} free={m.visitMode === VisitMode.Free} />
            )}

            <section className="flex flex-col gap-2" aria-label={t('detail.receivedForms')}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold">
                  {t('detail.receivedForms')}
                  {submissions.data && <span className="ml-2 text-sm font-normal text-muted-foreground">{filtered.length}</span>}
                </h2>
                <div className="flex items-center gap-2">
                  {filtersActive && (
                    <Button variant="ghost" size="sm" onClick={resetFilters}>
                      <X aria-hidden /> {t('detail.clearFilters')}
                    </Button>
                  )}
                  <ExportButton
                    path="/exports/submissions"
                    params={{
                      missionId: m.id,
                      agentId: agentFilter === ALL ? undefined : agentFilter,
                      status: statusFilter === ALL ? undefined : statusFilter,
                      from: from || undefined,
                      to: to || undefined,
                    }}
                    description={
                      agentFilter !== ALL || statusFilter !== ALL || from || to ? t('detail.exportFiltered') : t('detail.exportAll')
                    }
                  />
                </div>
              </div>
              <div className="grid gap-3 rounded-lg border bg-card p-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="flex flex-col gap-1.5">
                  <Label>{t('detail.formsSearch')}</Label>
                  <SearchInput value={text} onChange={setText} placeholder={t('detail.formsSearchPlaceholder')} label={t('detail.formsSearchLabel')} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>{t('detail.agentFilter')}</Label>
                  <Select value={agentFilter} onValueChange={(v) => setAgentFilter(v ?? ALL)}>
                    <SelectTrigger className="w-full" aria-label={t('detail.agentFilter')}>
                      <SelectValue>
                        {(v: string) => (v === ALL ? t('detail.allAgents') : fullName(agents.data?.find((a) => a.id === v)))}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>{t('detail.allAgents')}</SelectItem>
                      {(m.contributions.length
                        ? m.contributions.map((c) => ({ id: c.agentId, name: fullName(c) }))
                        : (agents.data ?? []).map((a) => ({ id: a.id, name: fullName(a) }))
                      ).map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>{t('detail.status')}</Label>
                  <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v ?? ALL)}>
                    <SelectTrigger className="w-full" aria-label={t('detail.status')}>
                      <SelectValue>
                        {(v: string) =>
                          ({ [ALL]: t('detail.statusAll'), accepted: t('detail.statusAccepted'), rejected: t('detail.statusRejected') })[v]
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>{t('detail.statusAll')}</SelectItem>
                      <SelectItem value={SubmissionStatus.Accepted}>{t('detail.statusAccepted')}</SelectItem>
                      <SelectItem value={SubmissionStatus.Rejected}>{t('detail.statusRejected')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="sub-from">{t('detail.from')}</Label>
                  <Input id="sub-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="sub-to">{t('detail.to')}</Label>
                  <Input id="sub-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
                </div>
              </div>
              <QueryState query={submissions}>
                {!filtered.length ? (
                  <EmptyState
                    icon={FileText}
                    title={t('detail.emptyForms')}
                    description={filtersActive ? t('detail.emptyFormsFiltered') : t('detail.emptyFormsHint')}
                  />
                ) : (
                  <div className="overflow-x-auto rounded-lg border bg-card">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t('detail.colAgent')}</TableHead>
                          <TableHead>{t('detail.colSubmittedAt')}</TableHead>
                          {visits && <TableHead>{t('detail.colOutlet')}</TableHead>}
                          {m.type.fields.map((f) => (
                            <TableHead key={f.key}>{f.label}</TableHead>
                          ))}
                          <TableHead>{t('detail.colStatus')}</TableHead>
                          <TableHead>
                            <span className="sr-only">{t('detail.colActions')}</span>
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {paged.items.map((s) => (
                          <TableRow key={s.id} className={s.status === SubmissionStatus.Rejected ? 'text-muted-foreground' : undefined}>
                            <TableCell className="font-medium">{fullName(s.agent)}</TableCell>
                            <TableCell className="tabular-nums">{formatDateTime(s.submittedAt, settings.timezone)}</TableCell>
                            {visits && (
                              <TableCell>
                                <span className="flex flex-col">
                                  <span>{s.outletName ?? '—'}</span>
                                  {s.distanceM != null && (
                                    <span className="text-xs text-muted-foreground">{t('detail.atMeters', { meters: s.distanceM })}</span>
                                  )}
                                </span>
                              </TableCell>
                            )}
                            {m.type.fields.map((f) => {
                              const value = s.data[f.key]
                              return (
                                <TableCell key={f.key}>
                                  {f.type === FieldType.Products && value && typeof value === 'object' ? (
                                    <ReadingsCell value={value as ProductReadings} products={m.products?.[f.key] ?? []} />
                                  ) : f.type === FieldType.Photo && typeof value === 'string' ? (
                                    <SubmissionPhoto
                                      id={value}
                                      meta={s.photos?.[value]}
                                      label={f.label}
                                      agentName={fullName(s.agent)}
                                      zoneIds={(m.zones ?? []).map((z) => z.id)}
                                    />
                                  ) : (
                                    displayValue(f, value, t('boolYes'), t('boolNo'))
                                  )}
                                </TableCell>
                              )
                            })}
                            <TableCell>
                              {s.status === SubmissionStatus.Rejected ? (
                                <span className="flex flex-col gap-0.5">
                                  <StatusPill tone="alert" icon={Ban} label={t('detail.rejected')} />
                                  {s.rejectedReason && <span className="text-xs">« {s.rejectedReason} »</span>}
                                </span>
                              ) : (
                                <span className="flex flex-col items-start gap-1">
                                  <span className="text-sm">{t('detail.accepted')}</span>
                                  {s.dayId === null && <StatusPill tone="paused" icon={CalendarClock} label={t('detail.outOfDay')} />}
                                  {s.outOfZone && <StatusPill tone="paused" icon={MapPinOff} label={t('detail.outOfZone')} />}
                                </span>
                              )}
                            </TableCell>
                            <TableCell>
                              {s.status === SubmissionStatus.Accepted && (
                                <Button variant="ghost" size="sm" onClick={() => setRejecting(s)}>
                                  {t('detail.reject')}
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
                <Pagination page={paged.page} pages={paged.pages} total={paged.total} pageSize={paged.pageSize} onPage={paged.setPage} />
              </QueryState>
            </section>
          </>
        )}
      </QueryState>

      <Dialog open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('detail.rejectTitle')}</DialogTitle>
            <DialogDescription>{t('detail.rejectDesc')}</DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="reject-submission">{t('detail.reason')}</FieldLabel>
            <Textarea
              id="reject-submission"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              placeholder={t('detail.reasonPlaceholder')}
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejecting(null)}>
              {t('cancel')}
            </Button>
            <Button variant="destructive" disabled={!reason.trim() || reject.isPending} onClick={() => reject.mutate(undefined)}>
              {reject.isPending && <Loader2 className="animate-spin" aria-hidden />}
              {t('detail.reject')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {m && <MissionEditDialog mission={m} open={editing} onOpenChange={setEditing} />}
      <RemoveDialog
        target={removing && m ? { name: m.title, isActive: m.isActive } : null}
        onOpenChange={setRemoving}
        config={
          m
            ? {
                noun: t('detail.removeNoun'),
                url: `/missions/${m.id}`,
                deactivateEffect: t('detail.removeDeactivateEffect'),
                impactLabels: impactLabels(t).mission,
                invalidate: [['missions']],
                onRemoved: () => void navigate('/missions'),
              }
            : null
        }
      />
    </Page>
  )
}
