import { OutletStatus, Role } from '@suivi/shared'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import L from 'leaflet'
import { ClipboardList, Clock, FileUp, ListChecks, MapPin, MoreHorizontal, Plus, Store, Trash2, UserRoundCheck, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CircleMarker, Marker, Polygon, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import { ExportButton } from '@/components/app/export-button'
import { EmptyState, QueryState } from '@/components/app/page'
import { Pagination } from '@/components/app/pagination'
import { SearchInput } from '@/components/app/search-input'
import { BaseMap } from '@/components/map/base-map'
import { toLatLngs } from '@/components/map/geo'
import { LegendSection, MapTools } from '@/components/map/map-tools'
import { MapSplitLayout } from '@/components/map/split-layout'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { useAgents, useZones } from '@/lib/queries'
import { cn } from '@/lib/utils'
import { OutletFieldsDialog, OutletImportDialog, PurgeOutletsDialog, VisitFormsDialog } from './OutletAdminDialogs'
import { PendingAgentsDialog, PendingAgentsHint } from './PendingAgents'
import { type TransferTarget, TransferOutletsDialog } from './OutletAgent'
import { OutletFormDialog } from './OutletFormDialog'
import { OutletSheet, OutletStatusPill } from './OutletSheet'
import { categoryIcon, OVERDUE_COLOR, outletIcon } from './outlet-icons'
import { visitLabel } from './outlets'
import { StatusPill } from '@/components/app/status'
import { useSearchParams } from 'react-router'
import { OUTLET_STATUS, STATUSES, outletStatusLabel, type Outlet, type OutletPage, type OutletPoint } from './outlets'

const PAGE_SIZE = 50
const ALL = 'all'

/**
 * Points de vente : la carte colorée par statut et la liste filtrable. Ajout en cliquant sur
 * la carte (les agents les ajoutent sur place depuis l'app), import, export, fiche détaillée.
 */
export function OutletsPage() {
  const { t } = useTranslation('outlets')
  const { user } = useMe()
  const isAdmin = user.role === Role.Admin
  const canTransfer = isAdmin || user.role === Role.TeamLead
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<OutletStatus | null>(null)
  const [zoneId, setZoneId] = useState<string>(ALL)
  // Agent responsable : un agent, « none » (sans responsable) ou tous.
  const [agentId, setAgentId] = useState<string>(ALL)
  const [transfer, setTransfer] = useState<TransferTarget | null>(null)
  const agents = (useAgents().data ?? []).filter((a) => a.isActive)
  const [unlocated, setUnlocated] = useState(false)
  // Lien « points de vente en retard » (avis du matin, tableau de bord) : ?overdue=1.
  const [params] = useSearchParams()
  const [overdue, setOverdue] = useState(params.get('overdue') === '1')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  // Choix d'une position sur la carte : nouveau point de vente, ou déplacement d'une fiche.
  const [placing, setPlacing] = useState<{ outlet?: Outlet } | null>(null)
  const [form, setForm] = useState<{ outlet?: Outlet; position?: { lat: number; lng: number } } | null>(null)
  const [importing, setImporting] = useState(false)
  const [creatingAgents, setCreatingAgents] = useState(false)
  const [editingFields, setEditingFields] = useState(false)
  const [visitForms, setVisitForms] = useState(false)
  const [purging, setPurging] = useState(false)
  const [map, setMap] = useState<L.Map | null>(null)
  const zones = (useZones().data ?? []).filter((z) => z.isActive)

  useEffect(() => {
    const timer = setTimeout(() => setSearch(q.trim()), 300)
    return () => clearTimeout(timer)
  }, [q])
  useEffect(() => setPage(1), [search, status, zoneId, agentId, unlocated, overdue])

  const filters = {
    q: search || undefined,
    status: status ?? undefined,
    zoneId: zoneId === ALL ? undefined : zoneId,
    agentId: agentId === ALL ? undefined : agentId,
  }
  const list = useQuery({
    queryKey: ['outlets', 'list', filters, unlocated, overdue, page],
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<OutletPage>('/outlets', {
          params: { ...filters, unlocated: unlocated || undefined, overdue: overdue || undefined, page, limit: PAGE_SIZE },
        })
      ).data,
  })
  const points = useQuery({
    queryKey: ['outlets', 'map', filters.status, filters.zoneId, filters.agentId],
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<OutletPoint[]>('/outlets/map', {
          params: { status: filters.status, zoneId: filters.zoneId, agentId: filters.agentId, withApprox: true },
        })
      ).data,
  })
  const counts = list.data?.counts
  const total = counts ? Object.values(counts).reduce((a, b) => a + b, 0) : 0
  const items = list.data?.items ?? []

  const placeBar = placing && (
    <div className="absolute top-3 left-1/2 z-[400] flex w-[min(32rem,calc(100%-1.5rem))] -translate-x-1/2 items-center gap-2 rounded-lg border bg-card p-2 shadow-lg">
      <MapPin className="ml-1 size-4 shrink-0 text-primary" aria-hidden />
      <span className="flex-1 text-sm">
        {placing.outlet ? (
          <>
            {t('place.moveTo')} <strong>{placing.outlet.name}</strong>
          </>
        ) : (
          t('place.clickSpot')
        )}
      </span>
      <Button size="sm" variant="outline" onClick={() => setPlacing(null)}>
        {t('page.cancel')}
      </Button>
    </div>
  )

  return (
    <>
      <MapSplitLayout
        storageKey="outlets"
        title={t('page.title')}
        subtitle={t('page.count', { count: total })}
        collapsedSummary={t('page.count', { count: total })}
        actions={
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant={placing && !placing.outlet ? 'outline' : 'default'}
              onClick={() => {
                setSelected(null)
                setPlacing(placing && !placing.outlet ? null : {})
              }}
            >
              {placing && !placing.outlet ? <X aria-hidden /> : <Plus aria-hidden />}
              {placing && !placing.outlet ? t('page.cancel') : t('page.add')}
            </Button>
            {isAdmin && (
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button size="icon-sm" variant="outline" aria-label={t('page.moreActions')} />}>
                  <MoreHorizontal aria-hidden />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setImporting(true)}>
                    <FileUp aria-hidden /> {t('menu.import')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setEditingFields(true)}>
                    <ListChecks aria-hidden /> {t('menu.fields')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setVisitForms(true)}>
                    <ClipboardList aria-hidden /> {t('menu.visitForms')}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => setPurging(true)}>
                    <Trash2 aria-hidden /> {t('menu.purge')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        }
        panel={
          <>
            {isAdmin && <VisitFormsHint onChoose={() => setVisitForms(true)} />}
            {isAdmin && <PendingAgentsHint onOpen={() => setCreatingAgents(true)} />}
            <div className="flex flex-col gap-2 border-b px-3 py-2">
              <SearchInput value={q} onChange={setQ} placeholder={t('filter.searchPlaceholder')} label={t('g.searchLabel')} />
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('g.filterByStatus')}>
                <FilterChip active={status === null} onClick={() => setStatus(null)} label={t('g.all')} count={total} />
                {STATUSES.map((s) => (
                  <FilterChip
                    key={s}
                    active={status === s}
                    onClick={() => setStatus(status === s ? null : s)}
                    label={outletStatusLabel(s, t)}
                    count={counts?.[s] ?? 0}
                    color={OUTLET_STATUS[s].color}
                  />
                ))}
              </div>
              <div className="flex flex-col gap-2">
                <Select value={zoneId} onValueChange={(v) => v && setZoneId(v)}>
                  <SelectTrigger size="sm" className="w-full" aria-label={t('filter.zone')}>
                    <SelectValue>
                      {(v: string) => (v === ALL ? t('filter.allZones') : (zones.find((z) => z.id === v)?.name ?? t('filter.zoneFallback')))}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>{t('filter.allZones')}</SelectItem>
                    {zones.map((z) => (
                      <SelectItem key={z.id} value={z.id}>
                        {z.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {user.role !== Role.Agent && (
                  <div className="flex items-center gap-1.5">
                    <Select value={agentId} onValueChange={(v) => v && setAgentId(v)}>
                      <SelectTrigger size="sm" className="min-w-0 flex-1" aria-label={t('filter.agent')}>
                        <SelectValue>
                          {(v: string) =>
                            v === ALL
                              ? t('filter.allAgents')
                              : v === 'none'
                                ? t('g.noAgent')
                                : (() => {
                                    const a = agents.find((x) => x.id === v)
                                    return a ? `${a.firstName} ${a.lastName}` : t('g.agentFallback')
                                  })()
                          }
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={ALL}>{t('filter.allAgents')}</SelectItem>
                        <SelectItem value="none">{t('g.noAgent')}</SelectItem>
                        {agents.map((a) => (
                          <SelectItem key={a.id} value={a.id}>
                            {a.firstName} {a.lastName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {canTransfer &&
                      agentId !== ALL &&
                      agentId !== 'none' &&
                      // Sans autre filtre : le nombre affiché est bien celui de tous ses points de vente.
                      !search && !status && zoneId === ALL && !unlocated && !overdue &&
                      (list.data?.total ?? 0) > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const a = agents.find((x) => x.id === agentId)
                          if (a)
                            setTransfer({
                              kind: 'agent',
                              agent: { id: a.id, name: `${a.firstName} ${a.lastName}` },
                              count: list.data?.total ?? 0,
                            })
                        }}
                      >
                        <UserRoundCheck aria-hidden /> {t('filter.transferAll')}
                      </Button>
                    )}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant={unlocated ? 'secondary' : 'ghost'}
                    aria-pressed={unlocated}
                    onClick={() => setUnlocated((u) => !u)}
                  >
                    <MapPin aria-hidden /> {t('g.toLocate')}
                  </Button>
                  <Button
                    size="sm"
                    variant={overdue ? 'secondary' : 'ghost'}
                    aria-pressed={overdue}
                    onClick={() => setOverdue((o) => !o)}
                    style={!overdue && (list.data?.overdue ?? 0) > 0 ? { color: OVERDUE_COLOR } : undefined}
                  >
                    <Clock aria-hidden /> {t('g.overdue')}
                    {list.data ? ` (${list.data.overdue})` : ''}
                  </Button>
                  <ExportButton path="/outlets/export" params={filters} size="sm" description={t('filter.exportDescription')} />
                </div>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <QueryState query={list}>
                {total === 0 && !search && !status && zoneId === ALL ? (
                  <div className="p-3">
                    <EmptyState icon={Store} title={t('empty.title')} description={t('empty.desc')} />
                  </div>
                ) : items.length === 0 ? (
                  <p className="p-6 text-center text-sm text-muted-foreground">{t('g.noneMatch')}</p>
                ) : (
                  <ul className={cn('divide-y', list.isPlaceholderData && 'opacity-60')}>
                    {items.map((o) => (
                      <li key={o.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelected(o.id)
                            if (map && o.lat != null) map.flyTo([o.lat, o.lng!], Math.max(map.getZoom(), 16), { duration: 0.6 })
                          }}
                          onMouseEnter={() => setHovered(o.id)}
                          onMouseLeave={() => setHovered(null)}
                          className={cn(
                            'flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none',
                            selected === o.id && 'bg-primary/5',
                          )}
                        >
                          <CategoryBadge category={o.category} status={o.status} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{o.name}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {[
                                o.category,
                                o.zone?.name ?? (o.lat == null ? t('g.toLocate') : t('g.outOfZone')),
                                user.role !== Role.Agent && (o.agent?.name ?? t('g.noAgent')),
                                visitLabel(o, t),
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </span>
                          {o.overdue ? (
                            <StatusPill tone="paused" icon={Clock} label={t('g.overdue')} className="h-5" />
                          ) : (
                            <OutletStatusPill status={o.status} className="h-5" />
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </QueryState>
            </div>
            {list.data && list.data.total > PAGE_SIZE && (
              <div className="border-t px-3 py-2">
                <Pagination
                  page={page}
                  pages={Math.ceil(list.data.total / PAGE_SIZE)}
                  total={list.data.total}
                  pageSize={PAGE_SIZE}
                  onPage={setPage}
                />
              </div>
            )}
          </>
        }
        overlay={
          <>
            <MapTools
              legend={
                <div className="flex flex-col gap-3">
                  <LegendSection
                    title={t('legend.statusColor')}
                    items={STATUSES.map((s) => ({
                      swatch: <span className="size-3 rounded-full" style={{ background: OUTLET_STATUS[s].color }} />,
                      label: `${outletStatusLabel(s, t)}${s === 'inactive' ? ' (‖)' : s === 'closed' ? ' (×)' : ''}`,
                    }))}
                  />
                  <LegendSection
                    title={t('legend.marker')}
                    items={[
                      {
                        swatch: (
                          <span
                            className="flex size-3.5 items-center justify-center rounded-full text-white"
                            style={{ background: OVERDUE_COLOR }}
                          >
                            <Clock className="size-2.5" aria-hidden />
                          </span>
                        ),
                        label: t('legend.overdue'),
                      },
                    ]}
                  />
                  <LegendSection
                    title={t('legend.category')}
                    items={LEGEND_CATEGORIES.map((c) => {
                      const Icon = categoryIcon(c.lookup)
                      return { swatch: <Icon className="size-3.5 text-muted-foreground" aria-hidden />, label: t(`category.${c.key}`) }
                    })}
                  />
                </div>
              }
            />
            {placeBar}
          </>
        }
        map={
          <BaseMap mapRef={setMap} className={cn(placing && 'cursor-crosshair')}>
            {zones.map((z) => (
              <Polygon
                key={z.id}
                positions={toLatLngs(z.area)}
                pathOptions={{ color: '#64748b', weight: 1, dashArray: '4 4', fillOpacity: 0.03 }}
                interactive={false}
              />
            ))}
            <ApproxMarkers
              points={(points.data ?? []).filter((p) => p.approx && (!overdue || p.overdue))}
              onSelect={setSelected}
              onShowAll={() => setUnlocated(true)}
              placing={!!placing}
            />
            <OutletMarkers
              points={(points.data ?? []).filter((p) => !p.approx && (!overdue || p.overdue))}
              selected={selected}
              hovered={hovered}
              onSelect={setSelected}
              placing={!!placing}
            />
            <FitPoints points={points.data} />
            {placing && (
              <PickPosition
                onPick={(position) => {
                  setForm({ outlet: placing.outlet, position })
                  setPlacing(null)
                }}
              />
            )}
          </BaseMap>
        }
      />

      <OutletSheet
        id={selected}
        onOpenChange={(open) => !open && setSelected(null)}
        onSelect={setSelected}
        onMove={(outlet) => {
          setSelected(null)
          setPlacing({ outlet })
        }}
      />
      <OutletFormDialog
        open={!!form}
        onOpenChange={(open) => !open && setForm(null)}
        outlet={form?.outlet}
        position={form?.position}
        onSaved={(o) => setSelected(o.id)}
      />
      <TransferOutletsDialog target={transfer} onClose={() => setTransfer(null)} />
      {isAdmin && (
        <>
          <OutletImportDialog
            open={importing}
            onOpenChange={setImporting}
            onCreateAgents={() => setCreatingAgents(true)}
          />
          <PendingAgentsDialog open={creatingAgents} onOpenChange={setCreatingAgents} />
          <OutletFieldsDialog open={editingFields} onOpenChange={setEditingFields} />
          <VisitFormsDialog open={visitForms} onOpenChange={setVisitForms} />
          <PurgeOutletsDialog open={purging} onOpenChange={setPurging} />
        </>
      )}
    </>
  )
}

function FilterChip({
  active,
  onClick,
  label,
  count,
  color,
}: {
  active: boolean
  onClick: () => void
  label: string
  count: number
  color?: string
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors hover:bg-muted',
        active && 'border-primary bg-primary/10 text-primary hover:bg-primary/15',
      )}
    >
      {color && <span className="size-2 rounded-full" style={{ background: color }} aria-hidden />}
      {label}
      <span className="tabular-nums text-muted-foreground">{count.toLocaleString('fr-FR')}</span>
    </button>
  )
}

/** Points dessinés sur un canevas : des milliers restent fluides. */
/** Au-delà, une vue très dézoomée montre de simples pastilles (lisible et fluide). */
const PINS_MAX_FAR = 400
const FAR_ZOOM = 14

/** Chaque entrée : `lookup` (texte canonique pour l'icône) et `key` (clé de traduction). */
const LEGEND_CATEGORIES: { key: string; lookup: string }[] = [
  { key: 'shop', lookup: 'Boutique' },
  { key: 'minimarket', lookup: 'Supérette' },
  { key: 'kiosk', lookup: 'Kiosque' },
  { key: 'pharmacy', lookup: 'Pharmacie' },
  { key: 'bar', lookup: 'Maquis / Bar' },
  { key: 'restaurant', lookup: 'Restaurant' },
  { key: 'wholesaler', lookup: 'Grossiste' },
  { key: 'gasStation', lookup: 'Station-service' },
  { key: 'marketStall', lookup: 'Étal de marché' },
]

/** Icône du type de commerce sur fond de la couleur du statut (liste). */
function CategoryBadge({ category, status }: { category: string | null; status: OutletStatus }) {
  const Icon = categoryIcon(category)
  return (
    <span
      className="flex size-8 shrink-0 items-center justify-center rounded-full text-white"
      style={{ background: OUTLET_STATUS[status].color }}
      aria-hidden
    >
      <Icon className="size-4" />
    </span>
  )
}

/** Épingles avec l'icône du type de commerce ; pastilles sur canevas quand la vue est très large. */
function OutletMarkers({
  points,
  selected,
  hovered,
  onSelect,
  placing,
}: {
  points: OutletPoint[]
  selected: string | null
  hovered: string | null
  onSelect: (id: string) => void
  placing: boolean
}) {
  const { t } = useTranslation('outlets')
  const map = useMap()
  const [zoom, setZoom] = useState(() => map.getZoom())
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) })
  const renderer = useMemo(() => L.canvas({ padding: 0.5 }), [])
  const far = points.length > PINS_MAX_FAR && zoom < FAR_ZOOM
  return points.map((p) => {
    const focus = p.id === selected || p.id === hovered
    const tooltip = (
      <Tooltip direction="top">
        {p.name} · {outletStatusLabel(p.status, t)}
        {p.category && ` · ${p.category}`}
      </Tooltip>
    )
    if (far && !focus)
      return (
        <CircleMarker
          key={p.id}
          center={[p.lat, p.lng]}
          radius={5}
          interactive={!placing}
          pathOptions={{ renderer, color: '#ffffff', weight: 1.5, fillColor: OUTLET_STATUS[p.status].color, fillOpacity: 1 }}
          eventHandlers={{ click: () => onSelect(p.id) }}
        >
          {tooltip}
        </CircleMarker>
      )
    return (
      <Marker
        key={p.id}
        position={[p.lat, p.lng]}
        icon={outletIcon(p.category, p.status, focus, p.overdue)}
        zIndexOffset={focus ? 1000 : 0}
        interactive={!placing}
        keyboard={!placing}
        title={p.name}
        alt={`${p.name}, ${outletStatusLabel(p.status, t)}`}
        eventHandlers={{ click: () => onSelect(p.id) }}
      >
        {tooltip}
      </Marker>
    )
  })
}

/**
 * Points « à localiser » à leur position approximative (quartier ou centre-ville) : cercles en
 * pointillés, regroupés quand plusieurs partagent la même position. Ce n'est pas leur vraie place.
 */
function ApproxMarkers({
  points,
  onSelect,
  onShowAll,
  placing,
}: {
  points: OutletPoint[]
  onSelect: (id: string) => void
  /** Plusieurs au même endroit : afficher la liste des points de vente à localiser */
  onShowAll: () => void
  placing: boolean
}) {
  const { t } = useTranslation('outlets')
  const groups = useMemo(() => {
    const byPlace = new Map<string, OutletPoint[]>()
    for (const p of points) {
      const key = `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`
      byPlace.set(key, [...(byPlace.get(key) ?? []), p])
    }
    return [...byPlace.entries()]
  }, [points])
  return groups.map(([key, group]) => {
    const first = group[0]
    const where = t(first.approx === 'district' ? 'map.approxDistrict' : 'map.approxCity')
    return (
      <CircleMarker
        key={`approx-${key}`}
        center={[first.lat, first.lng]}
        radius={Math.min(9 + Math.sqrt(group.length) * 2, 22)}
        interactive={!placing}
        pathOptions={{ color: '#d97706', weight: 2, dashArray: '4 4', fillColor: '#d97706', fillOpacity: 0.12 }}
        eventHandlers={{ click: () => (group.length === 1 ? onSelect(first.id) : onShowAll()) }}
      >
        <Tooltip direction="top">
          {group.length === 1
            ? `${first.name} · ${t('map.approxOne')} (${where})`
            : t('map.approxGroup', { count: group.length, where })}
        </Tooltip>
      </CircleMarker>
    )
  })
}

/** Cadre la carte sur les points au premier chargement. */
function FitPoints({ points }: { points?: OutletPoint[] }) {
  const map = useMap()
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (done || !points?.length) return
    map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 16 })
    setDone(true)
  }, [map, points, done])
  return null
}

function PickPosition({ onPick }: { onPick: (position: { lat: number; lng: number }) => void }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) })
  return null
}

/**
 * Administrateur : tant qu'aucun formulaire de visite n'est choisi, les agents ne peuvent visiter
 * un point de vente qu'à travers une mission. Le réglage est indispensable : on le signale ici.
 */
function VisitFormsHint({ onChoose }: { onChoose: () => void }) {
  const { t } = useTranslation('outlets')
  const forms = useQuery({
    queryKey: ['outlets', 'visit-forms'],
    queryFn: async () => (await api.get<unknown[]>('/outlets/visit-forms')).data,
  })
  if (!forms.data || forms.data.length > 0) return null
  return (
    <div className="flex items-start gap-2 border-b bg-primary/5 px-3 py-2.5 text-sm">
      <ClipboardList className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      <p className="flex-1">{t('hint.visitForms')}</p>
      <Button size="sm" variant="outline" onClick={onChoose}>
        {t('hint.choose')}
      </Button>
    </div>
  )
}
