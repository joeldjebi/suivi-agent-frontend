import { Feature, FieldType, ProgressMethod, Role, VisitMode } from '@suivi/shared'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { dateInput, dueFromInput, fullName } from '@/lib/format'
import { useAgents, useApiMutation, useGroups, useMissionTypes, useZones } from '@/lib/queries'
import type { Mission } from '@/lib/types'
import { useFeature } from '@/lib/subscription'
import { OutletPicker } from '../outlets/OutletPicker'
import { eligibleZones, ZonePicker, type Assignment } from './ZonePicker'

export function MissionFormDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <MissionForm onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function MissionForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation('missions')
  const { user, settings } = useMe()
  const navigate = useNavigate()
  const types = useMissionTypes()
  const agents = useAgents()
  const groups = useGroups()
  const zones = useZones()
  const [zoneIds, setZoneIds] = useState<string[]>([])
  const [typeId, setTypeId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [titleEn, setTitleEn] = useState('')
  const [description, setDescription] = useState('')
  const [descriptionEn, setDescriptionEn] = useState('')
  const [assignTo, setAssignTo] = useState<'agent' | 'group' | 'open'>('agent')
  const [assigneeId, setAssigneeId] = useState<string | null>(null)
  const [method, setMethod] = useState<ProgressMethod>(ProgressMethod.Count)
  const [target, setTarget] = useState('')
  const [sumField, setSumField] = useState<string | null>(null)
  const [dueDate, setDueDate] = useState('')
  // Mission de visites : liste précise de points de vente, ou objectif libre.
  const outletsEnabled = useFeature(Feature.PointsOfSale)
  const [visitMode, setVisitMode] = useState<VisitMode>(VisitMode.List)
  const [outletIds, setOutletIds] = useState<string[]>([])
  const visits = method === ProgressMethod.Outlets
  const listVisits = visits && visitMode === VisitMode.List
  const [error, setError] = useState<string | null>(null)

  const type = types.data?.find((t) => t.id === typeId)
  const numberFields = type?.fields.filter((f) => f.type === FieldType.Number) ?? []
  const canAssignGroup = settings.useGroups && (groups.data?.length ?? 0) > 0
  const assignment: Assignment =
    assignTo === 'open'
      ? { kind: 'open' }
      : assignTo === 'group'
        ? { kind: 'group', groupId: assigneeId ?? '' }
        : { kind: 'agent', groupId: agents.data?.find((a) => a.id === assigneeId)?.groupId ?? null }
  const eligible = eligibleZones(zones.data ?? [], assignment, settings.useGroups)
  // Zones retenues : seulement celles encore permises par l'affectation choisie.
  const chosenZones = zoneIds.filter((id) => eligible.some((z) => z.id === id))

  const create = useApiMutation(
    () =>
      api.post<Mission>('/missions', {
        typeId,
        title: title.trim(),
        title_en: titleEn.trim() || undefined,
        description: description.trim() || undefined,
        description_en: descriptionEn.trim() || undefined,
        zoneIds: chosenZones,
        assigneeAgentId: assignTo === 'agent' ? assigneeId : undefined,
        assigneeGroupId: assignTo === 'group' ? assigneeId : undefined,
        progressMethod: method,
        targetValue: method === ProgressMethod.Manual || listVisits ? undefined : Number(target.replace(',', '.')),
        visitMode: visits ? visitMode : undefined,
        outletIds: listVisits ? outletIds : undefined,
        sumFieldKey: method === ProgressMethod.FieldSum ? sumField : undefined,
        dueDate: dueDate ? dueFromInput(dueDate) : undefined,
      }),
    {
      success: t('form.createdToast'),
      invalidate: [['missions']],
      onSuccess: (res) => {
        onDone()
        void navigate(`/missions/${res.data.id}`)
      },
    },
  )

  const submit = () => {
    const value = Number(target.replace(',', '.'))
    if (!typeId) return setError(t('form.errType'))
    if (!title.trim()) return setError(t('form.errTitle'))
    if (assignTo !== 'open' && !assigneeId) return setError(assignTo === 'agent' ? t('form.errAgent') : t('form.errGroup'))
    if (!chosenZones.length) return setError(t('form.errZone'))
    if (listVisits && !outletIds.length) return setError(t('form.errOutlets'))
    if (method !== ProgressMethod.Manual && !listVisits && !(value > 0)) return setError(t('form.errObjective'))
    if (method === ProgressMethod.FieldSum && !sumField) return setError(t('form.errSumField'))
    if (dueDate && dueDate < dateInput()) return setError(t('form.errDuePast'))
    setError(null)
    create.mutate(undefined)
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('form.title')}</DialogTitle>
        <DialogDescription>{t('form.desc')}</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field>
          <FieldLabel>{t('form.type')}</FieldLabel>
          <Select
            value={typeId}
            onValueChange={(v) => {
              setTypeId(v)
              setSumField(null)
            }}
          >
            <SelectTrigger className="w-full" aria-label={t('form.type')}>
              <SelectValue placeholder={t('form.typePlaceholder')}>
                {(v: string | null) => types.data?.find((ty) => ty.id === v)?.name}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {types.data?.map((ty) => (
                <SelectItem key={ty.id} value={ty.id}>
                  {ty.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {types.data?.length === 0 && (
            <FieldDescription>{user.role === Role.Admin ? t('form.createTypeFirst') : t('form.noTypeAskAdmin')}</FieldDescription>
          )}
        </Field>
        <Field>
          <FieldLabel htmlFor="mission-title">{t('form.titleLabel')}</FieldLabel>
          <Input id="mission-title" placeholder={t('form.titlePlaceholder')} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field>
          <FieldLabel htmlFor="mission-title-en">{t('form.titleEn')}</FieldLabel>
          <Input id="mission-title-en" placeholder={t('form.enPlaceholder')} value={titleEn} onChange={(e) => setTitleEn(e.target.value)} />
        </Field>
        <Field>
          <FieldLabel htmlFor="mission-desc">{t('form.instructions')}</FieldLabel>
          <Textarea id="mission-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field>
          <FieldLabel htmlFor="mission-desc-en">{t('form.instructionsEn')}</FieldLabel>
          <Textarea
            id="mission-desc-en"
            rows={2}
            placeholder={t('form.enPlaceholder')}
            value={descriptionEn}
            onChange={(e) => setDescriptionEn(e.target.value)}
          />
        </Field>

        <Field>
          <FieldLabel>{t('form.assignedTo')}</FieldLabel>
          <Tabs
            value={assignTo}
            onValueChange={(v) => {
              setAssignTo(v as typeof assignTo)
              setAssigneeId(null)
            }}
          >
            <TabsList className="w-full">
              <TabsTrigger value="agent">{t('form.agentTab')}</TabsTrigger>
              {canAssignGroup && <TabsTrigger value="group">{t('form.groupTab')}</TabsTrigger>}
              <TabsTrigger value="open">{t('form.openTab')}</TabsTrigger>
            </TabsList>
          </Tabs>
          {assignTo !== 'open' && (
            <Select value={assigneeId} onValueChange={setAssigneeId}>
              <SelectTrigger className="w-full" aria-label={assignTo === 'agent' ? t('form.agentLabel') : t('form.groupLabel')}>
                <SelectValue placeholder={assignTo === 'agent' ? t('form.chooseAgent') : t('form.chooseGroup')}>
                  {(v: string | null) =>
                    assignTo === 'agent' ? fullName(agents.data?.find((a) => a.id === v)) : groups.data?.find((g) => g.id === v)?.name
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {assignTo === 'agent'
                  ? agents.data
                      ?.filter((a) => a.isActive)
                      .map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {fullName(a)}
                        </SelectItem>
                      ))
                  : groups.data?.map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.name}
                      </SelectItem>
                    ))}
              </SelectContent>
            </Select>
          )}
          {assignTo === 'group' && <FieldDescription>{t('form.groupHint')}</FieldDescription>}
          {assignTo === 'open' && <FieldDescription>{t('form.openHint')}</FieldDescription>}
        </Field>

        <Field>
          <FieldLabel>{t('form.zones')}</FieldLabel>
          <ZonePicker
            zones={eligible}
            value={chosenZones}
            onChange={setZoneIds}
            groupName={(id) => groups.data?.find((g) => g.id === id)?.name}
          />
          <FieldDescription>{t('form.zonesHint')}</FieldDescription>
        </Field>

        <Field>
          <FieldLabel>{t('form.measure')}</FieldLabel>
          <Select value={method} onValueChange={(v) => v && setMethod(v as ProgressMethod)}>
            <SelectTrigger className="w-full" aria-label={t('form.measure')}>
              <SelectValue>{(v: ProgressMethod) => t(`common:progressMethod.${v}`)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {Object.values(ProgressMethod)
                .filter((m) => m !== ProgressMethod.Outlets || outletsEnabled)
                .map((m) => (
                  <SelectItem key={m} value={m} disabled={m === ProgressMethod.FieldSum && !numberFields.length}>
                    {t(`common:progressMethod.${m}`)}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          <FieldDescription>
            {method === ProgressMethod.Count && t('form.hintCount')}
            {method === ProgressMethod.FieldSum && t('form.hintFieldSum')}
            {method === ProgressMethod.Manual && t('form.hintManual')}
            {visits && t('form.hintVisits')}
          </FieldDescription>
        </Field>
        {visits && (
          <Field>
            <FieldLabel>{t('form.outletsToVisit')}</FieldLabel>
            <Tabs value={visitMode} onValueChange={(v) => setVisitMode(v as VisitMode)}>
              <TabsList className="w-full">
                <TabsTrigger value={VisitMode.List}>{t('form.listTab')}</TabsTrigger>
                <TabsTrigger value={VisitMode.Free}>{t('form.freeTab')}</TabsTrigger>
              </TabsList>
            </Tabs>
            {listVisits ? (
              <>
                <OutletPicker zoneIds={chosenZones} value={outletIds} onChange={setOutletIds} />
                <FieldDescription>{t('form.listHint', { count: outletIds.length })}</FieldDescription>
              </>
            ) : (
              <FieldDescription>{t('form.freeHint')}</FieldDescription>
            )}
          </Field>
        )}
        {method === ProgressMethod.FieldSum && (
          <Field>
            <FieldLabel>{t('form.sumField')}</FieldLabel>
            <Select value={sumField} onValueChange={setSumField}>
              <SelectTrigger className="w-full" aria-label={t('form.sumField')}>
                <SelectValue placeholder={t('form.sumFieldPlaceholder')}>
                  {(v: string | null) => numberFields.find((f) => f.key === v)?.label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {numberFields.map((f) => (
                  <SelectItem key={f.key} value={f.key}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {method !== ProgressMethod.Manual && !listVisits && (
            <Field>
              <FieldLabel htmlFor="mission-target">{visits ? t('form.outletsToVisit') : t('form.objective')}</FieldLabel>
              <Input
                id="mission-target"
                inputMode="decimal"
                placeholder={t('form.objectivePlaceholder')}
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              />
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="mission-due">{t('form.dueDate')}</FieldLabel>
            <Input id="mission-due" type="date" min={dateInput()} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </FieldGroup>
      <DialogFooter>
        <Button variant="outline" onClick={onDone}>
          {t('cancel')}
        </Button>
        <Button onClick={submit} disabled={create.isPending}>
          {create.isPending && <Loader2 className="animate-spin" aria-hidden />}
          {t('form.createMission')}
        </Button>
      </DialogFooter>
    </>
  )
}
