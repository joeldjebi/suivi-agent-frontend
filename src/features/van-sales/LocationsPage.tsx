import { StockLocationKind } from '@suivi/shared'
import { Loader2, Pencil, Plus, Truck, Warehouse } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyState, Page, PageHeader, QueryState } from '@/components/app/page'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { api } from '@/lib/api'
import { useAgents, useApiMutation } from '@/lib/queries'
import { LocationIcon } from './stock-ui'
import { useLocations, type StockLocation } from './van-sales'

const NONE = 'aucun'

/** Dépôts et camions de la structure ; chaque camion est confié à un agent vendeur. */
export function LocationsPage() {
  const { t } = useTranslation('vanSales')
  const locations = useLocations()
  const [editing, setEditing] = useState<StockLocation | 'depot' | 'van' | null>(null)
  const list = locations.data ?? []
  return (
    <Page>
      <PageHeader
        title={t('page.locationsTitle')}
        description={t('page.locationsDesc')}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setEditing('van')}>
              <Plus aria-hidden /> {t('loc.newVan')}
            </Button>
            <Button variant="outline" onClick={() => setEditing('depot')}>
              <Plus aria-hidden /> {t('loc.newDepot')}
            </Button>
          </div>
        }
      />
      <QueryState query={locations}>
        {list.length === 0 ? (
          <EmptyState
            icon={Warehouse}
            title={t('loc.emptyTitle')}
            description={t('loc.emptyDesc')}
            action={<Button onClick={() => setEditing('depot')}>{t('loc.emptyAction')}</Button>}
          />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((l) => (
              <li key={l.id} className={`flex items-start gap-3 rounded-lg border bg-card p-4 ${l.isActive ? '' : 'opacity-60'}`}>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
                  <LocationIcon kind={l.kind} className="size-5 text-muted-foreground" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium break-words">
                    {l.name}
                    {!l.isActive && (
                      <Badge variant="outline" className="ml-2">
                        {t('loc.removed')}
                      </Badge>
                    )}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {l.kind === StockLocationKind.Van ? (
                      <>
                        {t('loc.vanLabel')}
                        {l.plate && ` · ${l.plate}`}
                        <span className="block">{l.agentName ? t('loc.agentLabel', { name: l.agentName }) : t('loc.noAgentAssigned')}</span>
                      </>
                    ) : (
                      t('loc.depotLabel')
                    )}
                  </p>
                </div>
                <Button variant="ghost" size="icon" aria-label={t('loc.editAria', { name: l.name })} onClick={() => setEditing(l)}>
                  <Pencil aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      {editing && (
        <LocationDialog
          location={typeof editing === 'string' ? null : editing}
          kind={typeof editing === 'string' ? editing : editing.kind}
          taken={list.filter((l) => l.isActive && l.agentId).map((l) => ({ agentId: l.agentId!, id: l.id, name: l.name }))}
          onClose={() => setEditing(null)}
        />
      )}
    </Page>
  )
}

function LocationDialog({
  location,
  kind,
  taken,
  onClose,
}: {
  location: StockLocation | null
  kind: 'depot' | 'van'
  /** Agents qui ont déjà un camion actif */
  taken: { agentId: string; id: string; name: string }[]
  onClose: () => void
}) {
  const { t } = useTranslation('vanSales')
  const agents = useAgents()
  const [name, setName] = useState(location?.name ?? '')
  const [plate, setPlate] = useState(location?.plate ?? '')
  const [agentId, setAgentId] = useState(location?.agentId ?? NONE)
  const [isActive, setIsActive] = useState(location?.isActive ?? true)
  const isVan = kind === 'van'
  const save = useApiMutation(
    () => {
      const body = {
        name: name.trim(),
        ...(isVan ? { plate: plate.trim() || null, agentId: agentId === NONE ? null : agentId } : {}),
      }
      return location
        ? api.patch<StockLocation>(`/stock/locations/${location.id}`, { ...body, isActive }).then((r) => r.data)
        : api.post<StockLocation>('/stock/locations', { ...body, kind }).then((r) => r.data)
    },
    {
      success: location ? t('toast.saved') : isVan ? t('toast.vanCreated') : t('toast.depotCreated'),
      invalidate: [['stock']],
      onSuccess: onClose,
    },
  )
  const Icon = isVan ? Truck : Warehouse
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Icon className="size-5" aria-hidden />
            {location ? location.name : isVan ? t('loc.newVan') : t('loc.newDepot')}
          </DialogTitle>
          <DialogDescription>{isVan ? t('loc.vanDesc') : t('loc.depotDesc')}</DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="location-name">{t('field.name')}</FieldLabel>
          <Input
            id="location-name"
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            placeholder={isVan ? t('loc.namePlaceholderVan') : t('loc.namePlaceholderDepot')}
          />
        </Field>
        {isVan && (
          <>
            <Field>
              <FieldLabel htmlFor="location-plate">{t('field.plate')}</FieldLabel>
              <Input
                id="location-plate"
                value={plate}
                maxLength={20}
                onChange={(e) => setPlate(e.target.value.toUpperCase())}
                placeholder={t('loc.platePlaceholder')}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="location-agent">{t('field.sellingAgent')}</FieldLabel>
              <Select value={agentId} onValueChange={(v) => setAgentId(v ?? NONE)}>
                <SelectTrigger id="location-agent" className="w-full">
                  <SelectValue>
                    {(v: string) => {
                      if (v === NONE) return t('loc.noAgentYet')
                      const a = agents.data?.find((x) => x.id === v)
                      return a ? `${a.firstName} ${a.lastName}` : (location?.agentName ?? t('loc.ellipsis'))
                    }}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>{t('loc.noAgentYet')}</SelectItem>
                  {(agents.data ?? [])
                    .filter((a) => a.isActive)
                    .map((a) => {
                      const other = taken.find((tk) => tk.agentId === a.id && tk.id !== location?.id)
                      return (
                        <SelectItem key={a.id} value={a.id} disabled={!!other}>
                          {a.firstName} {a.lastName}
                          {other && ` ${t('loc.alreadyOn', { name: other.name })}`}
                        </SelectItem>
                      )
                    })}
                </SelectContent>
              </Select>
            </Field>
          </>
        )}
        {location && (
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={isActive} onCheckedChange={setIsActive} />
            {t('loc.inService')}
          </label>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common:cancel')}
          </Button>
          <Button disabled={!name.trim() || save.isPending} onClick={() => save.mutate(undefined)}>
            {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {location ? t('common:save') : t('g.create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
