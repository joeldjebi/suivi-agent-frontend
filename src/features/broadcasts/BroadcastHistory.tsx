import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import {
  BellRing,
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  Eye,
  History,
  Loader2,
  RotateCw,
  Smartphone,
  SmartphoneNfc,
  XCircle,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyState, QueryState } from '@/components/app/page'
import { Pagination } from '@/components/app/pagination'
import { SearchInput } from '@/components/app/search-input'
import { StatusPill } from '@/components/app/status'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api } from '@/lib/api'
import { formatDateTime } from '@/lib/format'
import { useApiMutation } from '@/lib/queries'
import type { Page as PageOf } from '@/lib/types'

type BroadcastStatus = 'sent' | 'partial' | 'failed' | 'pending' | 'legacy'
type DeliveryStatus = 'sent' | 'failed' | 'no_device' | 'pending'

export interface BroadcastRow {
  id: string
  title: string
  body: string
  audience: unknown
  recipients: number
  reachable: number
  createdAt: string
  authorName: string | null
  status: BroadcastStatus
  sent: number
  failed: number
  noDevice: number
  pending: number
  read: number
}

interface Recipient {
  userId: string
  name: string
  role: string
  status: DeliveryStatus | null
  errorCode: string | null
  attempts: number
  lastAttemptAt: string | null
  readAt: string | null
}

interface BroadcastDetail {
  id: string
  title: string
  body: string
  createdAt: string
  authorName: string | null
  recipients: Recipient[]
}

type Tone = 'active' | 'paused' | 'alert' | 'ended' | 'info'

const STATUS: Record<BroadcastStatus, [Tone, LucideIcon]> = {
  sent: ['active', CheckCircle2],
  partial: ['paused', SmartphoneNfc],
  failed: ['alert', XCircle],
  pending: ['info', CircleDashed],
  legacy: ['ended', History],
}

const DELIVERY: Record<DeliveryStatus, [Tone, LucideIcon]> = {
  sent: ['active', Smartphone],
  failed: ['alert', XCircle],
  no_device: ['ended', CircleDashed],
  pending: ['info', Loader2],
}

/** Raison d'un échec, en clair (codes de Firebase et du serveur). */
function failureReason(code: string | null, t: TFunction<'broadcasts'>): string {
  switch (code) {
    case 'messaging/registration-token-not-registered':
      return t('failure.uninstalled')
    case 'messaging/invalid-registration-token':
      return t('failure.unknownPhone')
    case 'messaging/third-party-auth-error':
      return t('failure.appleRefused')
    case 'messaging/mismatched-credential':
      return t('failure.badSettings')
    case 'push_not_in_plan':
      return t('failure.notInPlan')
    case 'push_unavailable':
      return t('failure.unavailable')
    default:
      return t('failure.generic')
  }
}

const FILTERS: (BroadcastStatus | 'all')[] = ['all', 'sent', 'partial', 'failed']

const PAGE_SIZE = 20

/**
 * Envois précédents : statut de chaque envoi (envoyé, partiel, échec), compteurs par
 * destinataire, et détail avec renvoi aux personnes choisies.
 */
export function BroadcastHistory({ audienceSummary }: { audienceSummary: (audience: never) => string }) {
  const { t } = useTranslation('broadcasts')
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<BroadcastStatus | 'all'>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const history = useQuery({
    queryKey: ['broadcasts', 'history', { page, search, status }],
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<PageOf<BroadcastRow>>('/broadcasts', {
          params: { page, limit: PAGE_SIZE, q: search.trim() || undefined, status: status === 'all' ? undefined : status },
        })
      ).data,
    // Envoi en cours : le suivi arrive quelques secondes après.
    refetchInterval: (q) => (q.state.data?.items.some((b) => b.status === 'pending') ? 2000 : false),
  })
  const data = history.data
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-base font-semibold">{t('history.title')}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1" role="group" aria-label={t('history.filterByStatus')}>
            {FILTERS.map((f) => (
              <Button
                key={f}
                size="sm"
                variant={status === f ? 'default' : 'outline'}
                aria-pressed={status === f}
                onClick={() => {
                  setStatus(f)
                  setPage(1)
                }}
              >
                {t(`filter.${f}`)}
              </Button>
            ))}
          </div>
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v)
              setPage(1)
            }}
            placeholder={t('history.searchPlaceholder')}
            label={t('history.searchLabel')}
          />
        </div>
      </div>
      <QueryState query={history}>
        {data?.items.length === 0 ? (
          <EmptyState
            icon={BellRing}
            title={search || status !== 'all' ? t('history.emptyFilteredTitle') : t('history.emptyTitle')}
            description={search || status !== 'all' ? t('history.emptyFilteredDesc') : t('history.emptyDesc')}
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('history.col.date')}</TableHead>
                  <TableHead>{t('history.col.notification')}</TableHead>
                  <TableHead>{t('history.col.recipients')}</TableHead>
                  <TableHead>{t('history.col.status')}</TableHead>
                  <TableHead>{t('history.col.tracking')}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t('history.col.detail')}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.items.map((b) => {
                  const [tone, icon] = STATUS[b.status]
                  return (
                    <TableRow key={b.id} className="cursor-pointer" onClick={() => setOpenId(b.id)}>
                      <TableCell className="align-top text-sm whitespace-nowrap">
                        {formatDateTime(b.createdAt)}
                        <div className="text-xs text-muted-foreground">{b.authorName ?? ''}</div>
                      </TableCell>
                      <TableCell className="max-w-md align-top">
                        <div className="font-medium">{b.title}</div>
                        <div className="line-clamp-2 text-sm whitespace-normal text-muted-foreground">{b.body}</div>
                      </TableCell>
                      <TableCell className="align-top text-sm">
                        {audienceSummary(b.audience as never)}
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {t('history.peopleCount', { count: b.recipients })}
                        </div>
                      </TableCell>
                      <TableCell className="align-top">
                        <StatusPill tone={tone} icon={icon} label={t(`status.${b.status}`)} />
                      </TableCell>
                      <TableCell className="align-top text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                        {b.status === 'legacy' ? (
                          <div>{t('history.onPhone', { count: b.reachable })}</div>
                        ) : (
                          <>
                            <div>{t('history.sentCount', { count: b.sent })}</div>
                            {b.failed > 0 && <div className="text-status-alert">{t('history.failedCount', { count: b.failed })}</div>}
                            {b.noDevice > 0 && <div>{t('history.noDeviceCount', { count: b.noDevice })}</div>}
                          </>
                        )}
                        <div>{t('history.readCount', { count: b.read })}</div>
                      </TableCell>
                      <TableCell className="align-top">
                        <Button variant="ghost" size="icon-sm" aria-label={t('history.viewDetail', { title: b.title })}>
                          <ChevronRight aria-hidden />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
        {data && <Pagination page={page} pages={pages} total={data.total} pageSize={data.limit} onPage={setPage} />}
      </QueryState>
      <BroadcastSheet id={openId} onClose={() => setOpenId(null)} />
    </section>
  )
}

type RecipientFilter = 'all' | 'failed' | 'no_device' | 'unread'

const RECIPIENT_FILTERS: RecipientFilter[] = ['all', 'failed', 'no_device', 'unread']

/** Détail d'un envoi : état par destinataire, sélection et renvoi. */
function BroadcastSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 data-[side=right]:sm:max-w-2xl">
        {id && <BroadcastDetailView key={id} id={id} />}
      </SheetContent>
    </Sheet>
  )
}

function BroadcastDetailView({ id }: { id: string }) {
  const { t } = useTranslation('broadcasts')
  const [filter, setFilter] = useState<RecipientFilter>('all')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const detail = useQuery({
    queryKey: ['broadcasts', 'detail', id],
    queryFn: async () => (await api.get<BroadcastDetail>(`/broadcasts/${id}`)).data,
    refetchInterval: (q) => (q.state.data?.recipients.some((r) => r.status === 'pending') ? 2000 : false),
  })
  const resend = useApiMutation((userIds: string[]) => api.post<{ resent: number }>(`/broadcasts/${id}/resend`, { userIds }), {
    success: t('toast.resent'),
    invalidate: [['broadcasts']],
    onSuccess: () => setSelected(new Set()),
  })
  const d = detail.data
  const shown =
    d?.recipients.filter((r) =>
      filter === 'all'
        ? true
        : filter === 'unread'
          ? !r.readAt
          : filter === 'failed'
            ? r.status === 'failed'
            : r.status === 'no_device' || r.status === null,
    ) ?? []
  const toggle = (userId: string, on: boolean) => {
    const next = new Set(selected)
    if (on) next.add(userId)
    else next.delete(userId)
    setSelected(next)
  }
  const allShown = shown.length > 0 && shown.every((r) => selected.has(r.userId))

  return (
    <>
      <SheetHeader>
        <SheetTitle>{d?.title ?? t('detail.fallbackTitle')}</SheetTitle>
        <SheetDescription>{d ? `${formatDateTime(d.createdAt)}${d.authorName ? ` · ${d.authorName}` : ''}` : ''}</SheetDescription>
      </SheetHeader>
      <div className="flex min-h-0 flex-1 flex-col gap-3 px-4">
        <QueryState query={detail}>
          {d && (
            <>
              <p className="rounded-lg border bg-muted/40 p-3 text-sm whitespace-pre-line">{d.body}</p>
              <div className="flex flex-wrap gap-1" role="group" aria-label={t('detail.filterRecipients')}>
                {RECIPIENT_FILTERS.map((f) => (
                  <Button
                    key={f}
                    size="xs"
                    variant={filter === f ? 'default' : 'outline'}
                    aria-pressed={filter === f}
                    onClick={() => setFilter(f)}
                  >
                    {t(`recipientFilter.${f}`)}
                  </Button>
                ))}
              </div>
              <div className="min-h-0 flex-1 overflow-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-8">
                        <Checkbox
                          aria-label={t('detail.selectAll')}
                          checked={allShown}
                          disabled={!shown.length}
                          onCheckedChange={(c) => setSelected(c ? new Set([...selected, ...shown.map((r) => r.userId)]) : new Set())}
                        />
                      </TableHead>
                      <TableHead>{t('detail.col.person')}</TableHead>
                      <TableHead>{t('detail.col.state')}</TableHead>
                      <TableHead>
                        <span className="sr-only">{t('detail.col.resend')}</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shown.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} className="py-6 text-center text-sm text-muted-foreground">
                          {t('detail.emptyCategory')}
                        </TableCell>
                      </TableRow>
                    )}
                    {shown.map((r) => {
                      const [tone, icon] = DELIVERY[r.status ?? 'no_device']
                      return (
                        <TableRow key={r.userId}>
                          <TableCell>
                            <Checkbox
                              aria-label={t('detail.selectOne', { name: r.name })}
                              checked={selected.has(r.userId)}
                              onCheckedChange={(c) => toggle(r.userId, !!c)}
                            />
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">{r.name}</div>
                            <div className="text-xs text-muted-foreground">{t(`common:roles.${r.role}`, { defaultValue: '' })}</div>
                          </TableCell>
                          <TableCell className="whitespace-normal">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusPill tone={tone} icon={icon} label={t(`delivery.${r.status ?? 'no_device'}`)} />
                              {r.readAt && <StatusPill tone="active" icon={Eye} label={t('detail.read')} />}
                            </div>
                            <div className="mt-1 text-xs text-muted-foreground">
                              {r.status === 'failed' && failureReason(r.errorCode, t)}
                              {(r.status === 'no_device' || r.status === null) && t('detail.noDeviceReason')}
                              {r.attempts > 1 && ` · ${t('detail.attempts', { count: r.attempts })}`}
                              {r.lastAttemptAt && r.status !== 'pending' && ` · ${formatDateTime(r.lastAttemptAt)}`}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={resend.isPending || r.status === 'pending'}
                              onClick={() => resend.mutate([r.userId])}
                            >
                              <RotateCw aria-hidden /> {t('detail.resend')}
                            </Button>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </QueryState>
      </div>
      <SheetFooter>
        <Button disabled={!selected.size || resend.isPending} onClick={() => resend.mutate([...selected])}>
          {resend.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <RotateCw aria-hidden />}
          {selected.size ? t('detail.resendTo', { count: selected.size }) : t('detail.resendSelected')}
        </Button>
      </SheetFooter>
    </>
  )
}
