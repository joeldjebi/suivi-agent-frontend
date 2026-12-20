import { AlertType, type AgentAlertInfo } from '@suivi/shared'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { CheckCircle2, ExternalLink, Hand, Loader2, Map as MapIcon, Phone, ShieldCheck, Siren } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { EmptyState, Page, PageHeader, QueryState } from '@/components/app/page'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { alertDetail, alertLabel, ALERT_META, sosMapUrl, useOpenAlerts } from '@/lib/alerts'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDateTime, formatPhone, formatRelative, formatTime, fullName } from '@/lib/format'
import { useApiMutation } from '@/lib/queries'
import { cn } from '@/lib/utils'

const ALL = 'all'

/** « depuis 12 min » / « 1 h 05 ». */
function duration(from: string, to: string | null, now: number) {
  const minutes = Math.max(1, Math.round(((to ? Date.parse(to) : now) - Date.parse(from)) / 60_000))
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`
}

/**
 * Centre d'alertes des responsables : situations à surveiller sur le terrain, ouvertes et
 * refermées automatiquement, et prises en charge par un responsable.
 */
export function AlertsPage() {
  const { t } = useTranslation('live')
  const { settings } = useMe()
  const [tab, setTab] = useState<'open' | 'resolved'>('open')
  const [type, setType] = useState<string>(ALL)
  const [acking, setAcking] = useState<AgentAlertInfo | null>(null)
  const [note, setNote] = useState('')
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])

  const open = useOpenAlerts()
  const history = useQuery({
    queryKey: ['alerts', 'resolved', type],
    enabled: tab === 'resolved',
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<AgentAlertInfo[]>('/alerts', {
          params: { status: 'resolved', type: type === ALL ? undefined : type, from: new Date(now - 7 * 86400_000).toISOString() },
        })
      ).data,
  })
  const query = tab === 'open' ? open : history
  // Alertes sécurité en tête.
  const items = (query.data ?? [])
    .filter((a) => type === ALL || a.type === type)
    .sort((a, b) => Number(b.type === AlertType.Sos) - Number(a.type === AlertType.Sos))
  const [closing, setClosing] = useState<AgentAlertInfo | null>(null)
  const close = useApiMutation(() => api.post(`/alerts/${closing!.id}/close`, { note: note.trim() || undefined }), {
    success: t('alerts.closeSuccess'),
    invalidate: [['alerts']],
    onSuccess: () => {
      setClosing(null)
      setNote('')
    },
  })

  const ack = useApiMutation(() => api.post(`/alerts/${acking!.id}/ack`, { note: note.trim() || undefined }), {
    success: t('alerts.ackSuccess'),
    invalidate: [['alerts']],
    onSuccess: () => {
      setAcking(null)
      setNote('')
    },
  })

  return (
    <Page>
      <PageHeader title={t('alerts.title')} description={t('alerts.desc')} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Tabs value={tab} onValueChange={(v) => setTab(v as 'open' | 'resolved')}>
          <TabsList>
            <TabsTrigger value="open">
              {t('alerts.tabOpen')}
              {open.data ? ` (${open.data.length})` : ''}
            </TabsTrigger>
            <TabsTrigger value="resolved">{t('alerts.tabResolved')}</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex w-full flex-col gap-1.5 sm:w-60">
          <Label>{t('alerts.typeLabel')}</Label>
          <Select value={type} onValueChange={(v) => setType(v ?? ALL)}>
            <SelectTrigger className="w-full" aria-label={t('alerts.typeAria')}>
              <SelectValue>{(v: string) => (v === ALL ? t('alerts.allTypes') : alertLabel(v as AlertType, t))}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('alerts.allTypes')}</SelectItem>
              {Object.values(AlertType).map((at) => (
                <SelectItem key={at} value={at}>
                  {alertLabel(at, t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <QueryState query={query}>
        {items.length === 0 ? (
          <EmptyState
            icon={tab === 'open' ? CheckCircle2 : Siren}
            title={tab === 'open' ? t('alerts.emptyOpen') : t('alerts.emptyResolved')}
            description={tab === 'open' ? t('alerts.emptyOpenDesc') : t('alerts.emptyResolvedDesc')}
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((a) => {
              const meta = ALERT_META[a.type]
              const sos = a.type === AlertType.Sos
              const mapUrl = sos ? sosMapUrl(a) : null
              return (
                <li
                  key={a.id}
                  className={cn(
                    'flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-card p-3',
                    !a.resolvedAt && !a.acknowledgedAt && 'border-status-alert/30',
                    sos && !a.resolvedAt && 'border-2 border-status-alert bg-status-alert/5',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-full',
                      a.resolvedAt ? 'bg-muted text-muted-foreground' : 'bg-status-alert/10 text-status-alert',
                    )}
                  >
                    <meta.icon className="size-4" aria-hidden />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <p className="text-sm font-medium">
                      {fullName(a.agent)} ·{' '}
                      <span className={cn(!a.resolvedAt && 'text-status-alert')}>{alertLabel(a.type, t)}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {alertDetail(a, t, settings.timezone)} ·{' '}
                      {a.resolvedAt
                        ? t('alerts.detailResolved', {
                            date: formatDateTime(a.startedAt, settings.timezone),
                            duration: duration(a.startedAt, a.resolvedAt, now),
                          })
                        : t('alerts.detailOpen', {
                            duration: duration(a.startedAt, null, now),
                            relative: formatRelative(a.startedAt, now),
                          })}
                    </p>
                    {a.acknowledgedAt && (
                      <p className="mt-1 text-xs">
                        <Hand className="mr-1 inline size-3.5 align-[-2px] text-primary" aria-hidden />
                        {t('alerts.ackedBy', { name: fullName(a.acknowledgedBy), time: formatTime(a.acknowledgedAt, settings.timezone) })}
                        {a.note && t('alerts.ackedNote', { note: a.note })}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {sos && !a.resolvedAt && a.agent.phone && (
                      <Button size="sm" variant="outline" nativeButton={false} render={<a href={`tel:${a.agent.phone}`} />}>
                        <Phone aria-hidden /> {formatPhone(a.agent.phone)}
                      </Button>
                    )}
                    {mapUrl && (
                      <Button size="sm" variant="ghost" nativeButton={false} render={<a href={mapUrl} target="_blank" rel="noreferrer" />}>
                        <ExternalLink aria-hidden /> {t('alerts.btnPosition')}
                      </Button>
                    )}
                    {a.dayId && !a.resolvedAt && !sos && (
                      <Button size="sm" variant="ghost" nativeButton={false} render={<Link to={`/map?agent=${a.agent.id}`} />}>
                        <MapIcon aria-hidden /> {t('alerts.btnMap')}
                      </Button>
                    )}
                    {!a.resolvedAt && !a.acknowledgedAt && (
                      <Button size="sm" variant="outline" onClick={() => setAcking(a)}>
                        <Hand aria-hidden /> {t('alerts.btnAck')}
                      </Button>
                    )}
                    {sos && !a.resolvedAt && (
                      <Button size="sm" onClick={() => setClosing(a)}>
                        <ShieldCheck aria-hidden /> {t('alerts.btnClose')}
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </QueryState>

      <Dialog open={!!acking} onOpenChange={(o) => !o && setAcking(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('alerts.ackTitle')}</DialogTitle>
            <DialogDescription>
              {acking && `${t('alerts.ackDescPrefix', { type: alertLabel(acking.type, t), name: fullName(acking.agent) })} `}
              {t('alerts.ackDescSuffix')}
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="ack-note">{t('alerts.ackNoteLabel')}</FieldLabel>
            <Textarea
              id="ack-note"
              value={note}
              maxLength={300}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('alerts.ackNotePlaceholder')}
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAcking(null)}>
              {t('cancel')}
            </Button>
            <Button disabled={ack.isPending} onClick={() => ack.mutate(undefined)}>
              {ack.isPending && <Loader2 className="animate-spin" aria-hidden />}
              {t('alerts.btnAck')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!closing} onOpenChange={(o) => !o && setClosing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('alerts.closeTitle')}</DialogTitle>
            <DialogDescription>{closing && t('alerts.closeDesc', { name: fullName(closing.agent) })}</DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="close-note">{t('alerts.closeNoteLabel')}</FieldLabel>
            <Textarea
              id="close-note"
              value={note}
              maxLength={300}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('alerts.closeNotePlaceholder')}
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClosing(null)}>
              {t('cancel')}
            </Button>
            <Button disabled={close.isPending} onClick={() => close.mutate(undefined)}>
              {close.isPending && <Loader2 className="animate-spin" aria-hidden />}
              {t('alerts.closeConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Page>
  )
}
