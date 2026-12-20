import { Role } from '@suivi/shared'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import {
  BellRing,
  Check,
  Loader2,
  MapPinned,
  Search,
  Send,
  Smartphone,
  Target,
  UserCog,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Page, PageHeader } from '@/components/app/page'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { api, errorCode, errorMessage } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { fullName } from '@/lib/format'
import { useAllUsers, useApiMutation, useZones } from '@/lib/queries'
import type { Mission, Page as PageOf } from '@/lib/types'
import { cn } from '@/lib/utils'
import { BroadcastHistory } from './BroadcastHistory'

type Target = 'all' | 'agents' | 'leads' | 'users' | 'zones' | 'missions'

interface Audience {
  target: Target
  userIds?: string[]
  zoneIds?: string[]
  missionIds?: string[]
  includeLeads?: boolean
}

interface Preview {
  total: number
  agents: number
  leads: number
  reachable: number
  sample: string[]
}

const TITLE_MAX = 65
const BODY_MAX = 500

const TARGETS: { value: Target; icon: LucideIcon }[] = [
  { value: 'all', icon: BellRing },
  { value: 'agents', icon: Users },
  { value: 'leads', icon: UserCog },
  { value: 'users', icon: UsersRound },
  { value: 'zones', icon: MapPinned },
  { value: 'missions', icon: Target },
]

/** Résumé d'une audience pour l'historique. */
function audienceSummary(a: Audience, t: TFunction<'broadcasts'>): string {
  const leads = a.includeLeads ? t('summary.leadsSuffix') : ''
  switch (a.target) {
    case 'users':
      return t('summary.people', { count: a.userIds?.length ?? 0 })
    case 'zones':
      return `${t('summary.zones', { count: a.zoneIds?.length ?? 0 })}${leads}`
    case 'missions':
      return `${t('summary.missions', { count: a.missionIds?.length ?? 0 })}${leads}`
    default:
      return t(`target.${a.target}.label`)
  }
}

/** Délai avant de recalculer l'aperçu pendant la sélection. */
function useDebounced<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return debounced
}

/**
 * Notifications de l'administrateur à ses équipes : sur le téléphone (notification push) et
 * dans la liste des notifications de l'app.
 */
export function BroadcastsPage() {
  const [target, setTarget] = useState<Target>('all')
  const [userIds, setUserIds] = useState<string[]>([])
  const [zoneIds, setZoneIds] = useState<string[]>([])
  const [missionIds, setMissionIds] = useState<string[]>([])
  const [includeLeads, setIncludeLeads] = useState(false)
  const [title, setTitle] = useState('')
  const [titleEn, setTitleEn] = useState('')
  const [body, setBody] = useState('')
  const [bodyEn, setBodyEn] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [tried, setTried] = useState(false)
  const { tenant } = useMe()
  const { t } = useTranslation('broadcasts')

  const audience = useMemo<Audience>(
    () => ({
      target,
      ...(target === 'users' ? { userIds } : {}),
      ...(target === 'zones' ? { zoneIds, includeLeads } : {}),
      ...(target === 'missions' ? { missionIds, includeLeads } : {}),
    }),
    [target, userIds, zoneIds, missionIds, includeLeads],
  )
  const debouncedAudience = useDebounced(audience)

  const preview = useQuery({
    queryKey: ['broadcasts', 'preview', debouncedAudience],
    queryFn: async () => (await api.post<Preview>('/broadcasts/preview', { audience: debouncedAudience })).data,
    placeholderData: keepPreviousData,
    retry: false,
  })
  const emptySelection = errorCode(preview.error) === 'EMPTY_SELECTION'
  const count = preview.isError ? 0 : (preview.data?.total ?? 0)

  const send = useApiMutation(
    () =>
      api.post<{ recipients: number; reachable: number }>('/broadcasts', {
        title: title.trim(),
        title_en: titleEn.trim() || undefined,
        body: body.trim(),
        body_en: bodyEn.trim() || undefined,
        audience,
      }),
    {
      invalidate: [['broadcasts']],
      onSuccess: () => {
        setConfirming(false)
        setTitle('')
        setTitleEn('')
        setBody('')
        setBodyEn('')
        setTried(false)
      },
      success: t('toast.sent'),
    },
  )

  const titleError = tried && title.trim().length < 2 ? t('compose.titleRequired') : null
  const bodyError = tried && body.trim().length < 2 ? t('compose.bodyRequired') : null
  const ready = title.trim().length >= 2 && body.trim().length >= 2 && count > 0 && !preview.isFetching

  return (
    <Page>
      <PageHeader title={t('page.title')} description={t('page.description')} />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader>
            <CardTitle>{t('compose.title')}</CardTitle>
            <CardDescription>{t('compose.description')}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-3 text-sm font-medium">{t('compose.recipients')}</legend>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" role="radiogroup" aria-label={t('compose.recipients')}>
                {TARGETS.map((tg) => {
                  const on = target === tg.value
                  return (
                    <button
                      key={tg.value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setTarget(tg.value)}
                      className={cn(
                        'flex min-h-14 items-start gap-3 rounded-lg border p-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                        on ? 'border-primary bg-primary/5' : 'hover:bg-muted/50',
                      )}
                    >
                      <tg.icon className={cn('mt-0.5 size-4 shrink-0', on ? 'text-primary' : 'text-muted-foreground')} aria-hidden />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{t(`target.${tg.value}.label`)}</span>
                        <span className="block text-xs text-muted-foreground">{t(`target.${tg.value}.hint`)}</span>
                      </span>
                    </button>
                  )
                })}
              </div>

              {target === 'users' && <PeoplePicker value={userIds} onChange={setUserIds} />}
              {target === 'zones' && <ZonesPicker value={zoneIds} onChange={setZoneIds} />}
              {target === 'missions' && <MissionsPicker value={missionIds} onChange={setMissionIds} />}
              {(target === 'zones' || target === 'missions') && (
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldLabel htmlFor="broadcast-leads">{t('compose.includeLeads')}</FieldLabel>
                    <FieldDescription>{t('compose.includeLeadsHint')}</FieldDescription>
                  </FieldContent>
                  <Switch id="broadcast-leads" checked={includeLeads} onCheckedChange={setIncludeLeads} />
                </Field>
              )}
              {target === 'zones' && <p className="text-xs text-muted-foreground">{t('compose.zonesNote')}</p>}
              {target === 'missions' && <p className="text-xs text-muted-foreground">{t('compose.missionsNote')}</p>}
            </fieldset>

            <div className="flex flex-col gap-4">
              <Field data-invalid={!!titleError}>
                <div className="flex items-baseline justify-between gap-2">
                  <FieldLabel htmlFor="broadcast-title">{t('compose.titleLabel')}</FieldLabel>
                  <Counter value={title.length} max={TITLE_MAX} />
                </div>
                <Input
                  id="broadcast-title"
                  value={title}
                  maxLength={TITLE_MAX}
                  placeholder={t('compose.titlePlaceholder')}
                  aria-invalid={!!titleError}
                  onChange={(e) => setTitle(e.target.value)}
                />
                {titleError && <p className="text-sm text-destructive">{titleError}</p>}
              </Field>
              <Field>
                <FieldLabel htmlFor="broadcast-title-en">{t('compose.titleEnLabel')}</FieldLabel>
                <Input
                  id="broadcast-title-en"
                  value={titleEn}
                  maxLength={TITLE_MAX}
                  placeholder={t('compose.enPlaceholder')}
                  onChange={(e) => setTitleEn(e.target.value)}
                />
              </Field>
              <Field data-invalid={!!bodyError}>
                <div className="flex items-baseline justify-between gap-2">
                  <FieldLabel htmlFor="broadcast-body">{t('compose.bodyLabel')}</FieldLabel>
                  <Counter value={body.length} max={BODY_MAX} />
                </div>
                <Textarea
                  id="broadcast-body"
                  value={body}
                  rows={4}
                  maxLength={BODY_MAX}
                  placeholder={t('compose.bodyPlaceholder')}
                  aria-invalid={!!bodyError}
                  onChange={(e) => setBody(e.target.value)}
                />
                {bodyError ? (
                  <p className="text-sm text-destructive">{bodyError}</p>
                ) : (
                  <FieldDescription>{t('compose.bodyHint')}</FieldDescription>
                )}
              </Field>
              <Field>
                <FieldLabel htmlFor="broadcast-body-en">{t('compose.bodyEnLabel')}</FieldLabel>
                <Textarea
                  id="broadcast-body-en"
                  value={bodyEn}
                  rows={4}
                  maxLength={BODY_MAX}
                  placeholder={t('compose.enPlaceholder')}
                  onChange={(e) => setBodyEn(e.target.value)}
                />
                <FieldDescription>{t('compose.enHint')}</FieldDescription>
              </Field>
            </div>

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {emptySelection
                  ? t('compose.selectAtLeastOne')
                  : preview.isError
                    ? errorMessage(preview.error)
                    : count === 0 && preview.isSuccess
                      ? t('compose.noMatch')
                      : t('compose.recipientCount', { count })}
              </p>
              <Button
                onClick={() => {
                  setTried(true)
                  if (ready) setConfirming(true)
                }}
                disabled={count === 0}
              >
                <Send aria-hidden /> {t('compose.send')}
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4 lg:sticky lg:top-4">
          <PhonePreview structure={tenant.name} title={title} body={body} />
          <ReachCard preview={preview.isError ? undefined : preview.data} loading={preview.isFetching} />
        </div>
      </div>

      <BroadcastHistory audienceSummary={(a) => audienceSummary(a, t)} />

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('confirm.title', { count })}</DialogTitle>
            <DialogDescription>{t('confirm.description', { summary: audienceSummary(audience, t) })}</DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border bg-muted/40 p-3 text-sm">
            <div className="font-medium">{title.trim()}</div>
            <div className="mt-1 whitespace-pre-line text-muted-foreground">{body.trim()}</div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              {t('common:cancel')}
            </Button>
            <Button onClick={() => send.mutate(undefined)} disabled={send.isPending}>
              {send.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
              {t('compose.send')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Page>
  )
}

function Counter({ value, max }: { value: number; max: number }) {
  return (
    <span className={cn('text-xs tabular-nums', value >= max ? 'text-status-alert' : 'text-muted-foreground')}>
      {value} / {max}
    </span>
  )
}

/** Aperçu de la notification telle qu'elle s'affiche sur un téléphone verrouillé. */
function PhonePreview({ structure, title, body }: { structure: string; title: string; body: string }) {
  const { t } = useTranslation('broadcasts')
  return (
    <Card className="overflow-hidden p-0">
      <div className="bg-gradient-to-b from-slate-800 to-slate-900 px-4 pt-6 pb-8 text-white">
        <p className="text-center text-xs text-white/60">{t('phone.preview')}</p>
        <p className="mt-1 text-center text-4xl font-light tabular-nums">09:41</p>
        <div className="mt-5 rounded-2xl bg-white/15 p-3 backdrop-blur-sm">
          <div className="flex items-center gap-2 text-[11px] text-white/70">
            <span className="flex size-5 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Smartphone className="size-3" aria-hidden />
            </span>
            <span className="flex-1 truncate uppercase">{structure}</span>
            <span>{t('phone.now')}</span>
          </div>
          <p className={cn('mt-2 truncate text-sm font-semibold', !title && 'text-white/50')}>{title || t('phone.titlePlaceholder')}</p>
          <p className={cn('line-clamp-3 text-sm', body ? 'text-white/90' : 'text-white/50')}>{body || t('phone.bodyPlaceholder')}</p>
        </div>
      </div>
    </Card>
  )
}

function ReachCard({ preview, loading }: { preview: Preview | undefined; loading: boolean }) {
  const { t } = useTranslation('broadcasts')
  const share = preview?.total ? Math.round((preview.reachable / preview.total) * 100) : 0
  return (
    <Card className={cn(loading && 'opacity-70')}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {t('reach.title')} {loading && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-semibold tabular-nums">{preview?.total ?? 0}</span>
          <span className="text-sm text-muted-foreground">
            {preview ? `${t('reach.agents', { count: preview.agents })} · ${t('reach.leads', { count: preview.leads })}` : ''}
          </span>
        </div>
        {preview && preview.total > 0 && (
          <>
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between text-sm">
                <span>{t('reach.enabled')}</span>
                <span className="font-medium tabular-nums">
                  {preview.reachable} / {preview.total}
                </span>
              </div>
              <Progress value={share} aria-label={t('reach.progressAria')} />
              <p className="text-xs text-muted-foreground">
                {preview.reachable < preview.total ? t('reach.someUnreachable') : t('reach.allReachable')}
              </p>
            </div>
            <ul className="flex flex-col gap-1 text-sm">
              {preview.sample.map((name) => (
                <li key={name} className="flex items-center gap-2 truncate">
                  <Check className="size-3.5 shrink-0 text-status-active" aria-hidden /> {name}
                </li>
              ))}
              {preview.total > preview.sample.length && (
                <li className="text-xs text-muted-foreground">{t('reach.more', { count: preview.total - preview.sample.length })}</li>
              )}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  )
}

interface Option {
  id: string
  label: string
  hint?: string
}

/** Liste à cocher avec recherche. */
function Checklist({
  options,
  value,
  onChange,
  placeholder,
  empty,
  loading,
}: {
  options: Option[]
  value: string[]
  onChange: (ids: string[]) => void
  placeholder: string
  empty: string
  loading?: boolean
}) {
  const { t } = useTranslation('broadcasts')
  const [search, setSearch] = useState('')
  const q = search.trim().toLocaleLowerCase('fr')
  const shown = q ? options.filter((o) => `${o.label} ${o.hint ?? ''}`.toLocaleLowerCase('fr').includes(q)) : options
  const allShown = shown.length > 0 && shown.every((o) => value.includes(o.id))
  return (
    <div className="flex flex-col gap-2 rounded-lg border p-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            className="pl-8"
          />
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground tabular-nums">{t('picker.selected', { count: value.length })}</span>
          <Button
            variant="ghost"
            size="sm"
            disabled={!shown.length}
            onClick={() =>
              onChange(
                allShown ? value.filter((id) => !shown.some((o) => o.id === id)) : [...new Set([...value, ...shown.map((o) => o.id)])],
              )
            }
          >
            {allShown ? t('picker.clearAll') : t('picker.selectAll')}
          </Button>
        </div>
      </div>
      <div className="grid max-h-64 gap-0.5 overflow-y-auto sm:grid-cols-2">
        {loading ? (
          <p className="flex items-center gap-2 p-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden /> {t('common:loading')}
          </p>
        ) : shown.length === 0 ? (
          <p className="p-2 text-sm text-muted-foreground">{q ? t('picker.noResults') : empty}</p>
        ) : (
          shown.map((o) => {
            const checked = value.includes(o.id)
            return (
              <label key={o.id} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted">
                <Checkbox checked={checked} onCheckedChange={(on) => onChange(on ? [...value, o.id] : value.filter((id) => id !== o.id))} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{o.label}</span>
                  {o.hint && <span className="block truncate text-xs text-muted-foreground">{o.hint}</span>}
                </span>
              </label>
            )
          })
        )}
      </div>
    </div>
  )
}

function PeoplePicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const { t } = useTranslation('broadcasts')
  const users = useAllUsers()
  const options = (users.data ?? [])
    .filter((u) => u.isActive && u.role !== Role.Admin)
    .sort((a, b) => a.lastName.localeCompare(b.lastName, 'fr'))
    .map((u) => ({ id: u.id, label: fullName(u), hint: t(`common:roles.${u.role}`) }))
  return (
    <Checklist
      options={options}
      value={value}
      onChange={onChange}
      placeholder={t('picker.peoplePlaceholder')}
      empty={t('picker.peopleEmpty')}
      loading={users.isPending}
    />
  )
}

function ZonesPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const { t } = useTranslation('broadcasts')
  const zones = useZones()
  const options = (zones.data ?? []).map((z) => ({ id: z.id, label: z.name }))
  return (
    <Checklist
      options={options}
      value={value}
      onChange={onChange}
      placeholder={t('picker.zonesPlaceholder')}
      empty={t('picker.zonesEmpty')}
      loading={zones.isPending}
    />
  )
}

function MissionsPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const { t } = useTranslation('broadcasts')
  const missions = useQuery({
    queryKey: ['missions', 'broadcast-options'],
    queryFn: async () => (await api.get<PageOf<Mission>>('/missions', { params: { limit: 200 } })).data.items,
  })
  const options = (missions.data ?? []).map((m) => ({
    id: m.id,
    label: m.title,
    hint: m.assigneeAgentId
      ? t('picker.missionHint.agent')
      : m.assigneeGroupId
        ? t('picker.missionHint.group')
        : t('picker.missionHint.open'),
  }))
  return (
    <Checklist
      options={options}
      value={value}
      onChange={onChange}
      placeholder={t('picker.missionsPlaceholder')}
      empty={t('picker.missionsEmpty')}
      loading={missions.isPending}
    />
  )
}
