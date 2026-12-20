import { ApprovalMode, ExpirationAction, Feature, ZoneAccessWithoutGroups } from '@suivi/shared'
import { Loader2, Lock, Save } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Page, PageHeader } from '@/components/app/page'
import { Button } from '@/components/ui/button'
import { Field, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { api } from '@/lib/api'
import { useAuth, useMe } from '@/lib/auth'
import { useApiMutation } from '@/lib/queries'
import type { Settings } from '@/lib/types'
import { DurationSelect } from '@/components/app/duration-select'
import { formatMoney, useFeature } from '@/lib/subscription'
import { Progress } from '@/components/ui/progress'
import { usePhotoAiUsage } from '../photo-ai/photo-ai'

const TIMEZONES = ['Africa/Abidjan', 'Africa/Dakar', 'Africa/Lagos', 'Africa/Douala', 'Africa/Casablanca', 'Europe/Paris']

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 rounded-lg border bg-card p-4 md:grid-cols-[16rem_1fr] md:gap-8 md:p-5">
      <div>
        <h2 className="font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  )
}

function Toggle({
  id,
  label,
  description,
  checked,
  onChange,
  locked,
}: {
  id: string
  label: string
  description?: string
  checked: boolean
  onChange: (v: boolean) => void
  /** Réglage hors formule : explication à la place du contrôle actif */
  locked?: string
}) {
  return (
    <Field orientation="horizontal">
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {description && <FieldDescription>{description}</FieldDescription>}
        {locked && <LockedNote text={locked} />}
      </FieldContent>
      <Switch id={id} checked={checked} disabled={!!locked} onCheckedChange={onChange} />
    </Field>
  )
}

function LockedNote({ text }: { text: string }) {
  return (
    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <Lock className="size-3.5" aria-hidden /> {text}
    </p>
  )
}

/** Message de verrouillage d'un réglage absent de la formule. */
function useLocked(feature: Feature): string | undefined {
  const { t } = useTranslation('settings')
  const { subscription } = useMe()
  if (subscription.features.includes(feature)) return undefined
  const upgrade = subscription.upgrades?.[feature]
  return upgrade ? t('lockedIncluded', { name: upgrade.name }) : t('lockedNotIncluded')
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  description,
  locked,
}: {
  label: string
  value: T
  options: Record<T, string>
  onChange: (v: T) => void
  description?: string
  locked?: string
}) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      {locked && <LockedNote text={locked} />}
      <Select value={value} disabled={!!locked} onValueChange={(v) => v && onChange(v as T)}>
        <SelectTrigger className="w-full sm:w-72" aria-label={label}>
          <SelectValue>{(v: T) => options[v]}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(options) as T[]).map((k) => (
            <SelectItem key={k} value={k}>
              {options[k]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {description && <FieldDescription>{description}</FieldDescription>}
    </Field>
  )
}

function NumberInput({
  id,
  label,
  value,
  onChange,
  suffix,
  min,
  max,
  description,
}: {
  id: string
  label: string
  value: number
  onChange: (v: number) => void
  suffix: string
  min: number
  max: number
  description?: string
}) {
  const { t } = useTranslation('settings')
  const invalid = !Number.isInteger(value) || value < min || value > max
  return (
    <Field data-invalid={invalid}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="number"
          min={min}
          max={max}
          className="w-28"
          value={Number.isNaN(value) ? '' : value}
          aria-invalid={invalid}
          onChange={(e) => onChange(e.target.valueAsNumber)}
        />
        <span className="text-sm text-muted-foreground">{suffix}</span>
      </div>
      <FieldDescription>{invalid ? t('range', { min, max }) : description}</FieldDescription>
    </Field>
  )
}

export function SettingsPage() {
  const { settings } = useMe()
  // Nouveau brouillon dès que les paramètres enregistrés changent.
  return <SettingsForm key={JSON.stringify(settings)} settings={settings} />
}

function SettingsForm({ settings }: { settings: Settings }) {
  const { t } = useTranslation('settings')
  const { reload } = useAuth()
  const approvalModeLabel: Record<ApprovalMode, string> = {
    [ApprovalMode.Automatic]: t('common:approvalMode.automatic'),
    [ApprovalMode.Manual]: t('common:approvalMode.manual'),
    [ApprovalMode.Mixed]: t('common:approvalMode.mixed'),
  }
  const expirationActionLabel: Record<ExpirationAction, string> = {
    [ExpirationAction.AutoApprove]: t('common:expirationAction.auto_approve'),
    [ExpirationAction.ReleaseSeat]: t('common:expirationAction.release_seat'),
  }
  const [draft, setDraft] = useState<Settings>(settings)
  const groupsLocked = useLocked(Feature.Groups)
  const approvalLocked = useLocked(Feature.ManualApproval)
  const outletsEnabled = useFeature(Feature.PointsOfSale)
  const photoAi = useFeature(Feature.PhotoAi)

  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setDraft((d) => ({ ...d, [key]: value }))
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings)
  const valid =
    [
      draft.requestExpirationMinutes,
      draft.signalLostMinutes,
      draft.zoneExitToleranceMeters,
      draft.visitRadiusMeters ?? 0,
      draft.outletVisitFrequencyDays ?? 0,
      draft.zoneExitAlertMinutes,
      draft.positionRetentionDays,
      draft.alertLateMinutes,
      draft.alertImmobileRadiusM,
      draft.alertImmobileMinutes ?? 0,
      draft.alertBatteryPercent ?? 0,
    ].every(Number.isInteger) &&
    (draft.alertStartTime === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(draft.alertStartTime)) &&
    (draft.dailyReportTime === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(draft.dailyReportTime)) &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(draft.dailyResetTime)

  const save = useApiMutation(
    () => {
      // L'API refuse les champs non modifiables (tenantId, updatedAt).
      const body: Partial<Settings> & { updatedAt?: string } = { ...draft }
      delete body.tenantId
      delete body.updatedAt
      return api.patch('/settings', body)
    },
    { success: t('saved'), invalidate: [['zones'], ['groups']], onSuccess: () => void reload() },
  )

  const manual = draft.approvalMode !== ApprovalMode.Automatic
  const c = draft.mixedCriteria

  return (
    <Page>
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <Button disabled={!dirty || !valid || save.isPending} onClick={() => save.mutate(undefined)}>
            {save.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
            {t('save')}
          </Button>
        }
      />

      <Section title={t('org.title')} description={t('org.desc')}>
        <Toggle
          id="useGroups"
          label={t('org.useGroups')}
          description={t('org.useGroupsDesc')}
          checked={draft.useGroups}
          onChange={(v) => set('useGroups', v)}
          locked={groupsLocked}
        />
        {!draft.useGroups && (
          <Choice
            label={t('org.zoneAccess')}
            value={draft.zoneAccessWithoutGroups}
            options={{
              [ZoneAccessWithoutGroups.All]: t('org.zoneAccessAll'),
              [ZoneAccessWithoutGroups.Restricted]: t('org.zoneAccessRestricted'),
            }}
            onChange={(v) => set('zoneAccessWithoutGroups', v)}
            description={t('org.zoneAccessDesc')}
          />
        )}
      </Section>

      <Section title={t('zoneChoice.title')} description={t('zoneChoice.desc')}>
        <Choice
          label={t('zoneChoice.approvalMode')}
          value={draft.approvalMode}
          options={approvalModeLabel}
          onChange={(v) => set('approvalMode', v)}
          locked={approvalLocked}
          description={
            {
              [ApprovalMode.Automatic]: t('zoneChoice.approvalAutomatic'),
              [ApprovalMode.Manual]: t('zoneChoice.approvalManual'),
              [ApprovalMode.Mixed]: t('zoneChoice.approvalMixed'),
            }[draft.approvalMode]
          }
        />
        {draft.approvalMode === ApprovalMode.Mixed && (
          <div className="flex flex-col gap-3 rounded-md border bg-muted/40 p-3">
            <p className="text-sm font-medium">{t('zoneChoice.mixedTitle')}</p>
            <Toggle
              id="c-sensitive"
              label={t('zoneChoice.mixedSensitive')}
              checked={c.sensitiveZone}
              onChange={(v) => set('mixedCriteria', { ...c, sensitiveZone: v })}
            />
            <Toggle
              id="c-change"
              label={t('zoneChoice.mixedChange')}
              checked={c.zoneChange}
              onChange={(v) => set('mixedCriteria', { ...c, zoneChange: v })}
            />
            <Toggle
              id="c-probation"
              label={t('zoneChoice.mixedProbation')}
              checked={c.probationAgent}
              onChange={(v) => set('mixedCriteria', { ...c, probationAgent: v })}
            />
            <Toggle
              id="c-fill"
              label={t('zoneChoice.mixedFill')}
              checked={c.fillThresholdPercent !== null}
              onChange={(v) => set('mixedCriteria', { ...c, fillThresholdPercent: v ? 80 : null })}
            />
            {c.fillThresholdPercent !== null && (
              <NumberInput
                id="c-threshold"
                label={t('zoneChoice.mixedThreshold')}
                value={c.fillThresholdPercent}
                min={1}
                max={100}
                suffix={t('units.percent')}
                onChange={(v) => set('mixedCriteria', { ...c, fillThresholdPercent: v })}
              />
            )}
          </div>
        )}
        {manual && (
          <>
            <NumberInput
              id="expiration"
              label={t('zoneChoice.expiration')}
              value={draft.requestExpirationMinutes}
              min={1}
              max={1440}
              suffix={t('units.minutes')}
              onChange={(v) => set('requestExpirationMinutes', v)}
              description={t('zoneChoice.expirationDesc')}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Choice
                label={t('zoneChoice.expirationManual')}
                value={draft.expirationActionManual}
                options={expirationActionLabel}
                onChange={(v) => set('expirationActionManual', v as ExpirationAction)}
              />
              <Choice
                label={t('zoneChoice.expirationMixed')}
                value={draft.expirationActionMixed}
                options={expirationActionLabel}
                onChange={(v) => set('expirationActionMixed', v as ExpirationAction)}
              />
            </div>
          </>
        )}
        <Separator />
        <Toggle
          id="allowChange"
          label={t('zoneChoice.allowChange')}
          description={t('zoneChoice.allowChangeDesc')}
          checked={draft.allowZoneChangeBeforeStart}
          onChange={(v) => set('allowZoneChangeBeforeStart', v)}
        />
      </Section>

      <Section title={t('workday.title')} description={t('workday.desc')}>
        <Field>
          <FieldLabel htmlFor="workday">{t('workday.duration')}</FieldLabel>
          <DurationSelect id="workday" value={draft.workdayMinutes} onChange={(v) => v && set('workdayMinutes', v)} />
          <FieldDescription>{t('workday.durationDesc')}</FieldDescription>
        </Field>
        <Toggle
          id="zoneRequired"
          label={t('workday.zoneRequired')}
          checked={draft.zoneRequired}
          onChange={(v) => set('zoneRequired', v)}
        />
        <Toggle
          id="requireMobileTracking"
          label={t('workday.mobileTracking')}
          description={t('workday.mobileTrackingDesc')}
          checked={draft.requireMobileTracking}
          onChange={(v) => set('requireMobileTracking', v)}
        />
        {manual && (
          <Toggle
            id="startPending"
            label={t('workday.startPending')}
            description={t('workday.startPendingDesc')}
            checked={draft.startWhilePending}
            onChange={(v) => set('startWhilePending', v)}
          />
        )}
        <Toggle
          id="trackPause"
          label={t('workday.trackPause')}
          description={t('workday.trackPauseDesc')}
          checked={draft.trackDuringPause}
          onChange={(v) => set('trackDuringPause', v)}
        />
        <Toggle
          id="submissionRequiresDay"
          label={t('workday.submissionRequiresDay')}
          description={t('workday.submissionRequiresDayDesc')}
          checked={draft.submissionRequiresDay}
          onChange={(v) => set('submissionRequiresDay', v)}
        />
        {outletsEnabled && (
          <NumberInput
            id="visitRadius"
            label={t('workday.visitRadius')}
            value={draft.visitRadiusMeters}
            min={0}
            max={1000}
            suffix={t('units.meters')}
            onChange={(v) => set('visitRadiusMeters', v)}
            description={t('workday.visitRadiusDesc')}
          />
        )}
        {outletsEnabled && (
          <NumberInput
            id="outletFrequency"
            label={t('workday.outletFrequency')}
            value={draft.outletVisitFrequencyDays}
            min={0}
            max={365}
            suffix={t('units.days')}
            onChange={(v) => set('outletVisitFrequencyDays', v)}
            description={t('workday.outletFrequencyDesc')}
          />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.dailyResetTime)}>
            <FieldLabel htmlFor="resetTime">{t('workday.resetTime')}</FieldLabel>
            <div>
              <Input
                id="resetTime"
                type="time"
                className="w-32"
                value={draft.dailyResetTime}
                onChange={(e) => set('dailyResetTime', e.target.value)}
              />
            </div>
          </Field>
          <Choice
            label={t('workday.timezone')}
            value={draft.timezone}
            options={Object.fromEntries([...new Set([draft.timezone, ...TIMEZONES])].map((tz) => [tz, tz.replace('_', ' ')]))}
            onChange={(v) => set('timezone', v)}
          />
        </div>
        <Toggle
          id="autoEnd"
          label={t('workday.autoEnd')}
          description={t('workday.autoEndDesc')}
          checked={draft.autoEndDayAtReset}
          onChange={(v) => set('autoEndDayAtReset', v)}
        />
      </Section>

      <Section title={t('tracking.title')} description={t('tracking.desc')}>
        <NumberInput
          id="signalLost"
          label={t('tracking.signalLost')}
          value={draft.signalLostMinutes}
          min={1}
          max={240}
          suffix={t('units.minutes')}
          onChange={(v) => set('signalLostMinutes', v)}
          description={t('tracking.signalLostDesc')}
        />
        <NumberInput
          id="zoneExitTolerance"
          label={t('tracking.zoneExitTolerance')}
          value={draft.zoneExitToleranceMeters}
          min={0}
          max={500}
          suffix={t('units.meters')}
          onChange={(v) => set('zoneExitToleranceMeters', v)}
          description={t('tracking.zoneExitToleranceDesc')}
        />
        <NumberInput
          id="zoneExitAlert"
          label={t('tracking.zoneExitAlert')}
          value={draft.zoneExitAlertMinutes}
          min={1}
          max={120}
          suffix={t('units.minutes')}
          onChange={(v) => set('zoneExitAlertMinutes', v)}
          description={t('tracking.zoneExitAlertDesc')}
        />
        <NumberInput
          id="retention"
          label={t('tracking.retention')}
          value={draft.positionRetentionDays}
          min={1}
          max={3650}
          suffix={t('units.days')}
          onChange={(v) => set('positionRetentionDays', v)}
          description={t('tracking.retentionDesc')}
        />
      </Section>

      {photoAi && (
        <Section title={t('photoAi.title')} description={t('photoAi.desc')}>
          <div id="photo-ai" className="flex flex-col gap-4">
            <Toggle
              id="photoAiAuto"
              label={t('photoAi.auto')}
              description={t('photoAi.autoDesc')}
              checked={draft.photoAiAuto ?? true}
              onChange={(v) => set('photoAiAuto', v)}
            />
            <PhotoAiOverage checked={draft.photoAiOverage ?? false} onChange={(v) => set('photoAiOverage', v)} />
            <PhotoAiQuota />
          </div>
        </Section>
      )}

      <Section title={t('alerts.title')} description={t('alerts.desc')}>
        <Toggle
          id="dailyReport"
          label={t('alerts.dailyReport')}
          description={t('alerts.dailyReportDesc')}
          checked={draft.dailyReportTime !== null}
          onChange={(v) => set('dailyReportTime', v ? '19:00' : null)}
        />
        {draft.dailyReportTime !== null && (
          <Field data-invalid={!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.dailyReportTime)}>
            <FieldLabel htmlFor="reportTime">{t('alerts.reportTime')}</FieldLabel>
            <div>
              <Input
                id="reportTime"
                type="time"
                className="w-32"
                value={draft.dailyReportTime}
                onChange={(e) => set('dailyReportTime', e.target.value)}
              />
            </div>
          </Field>
        )}
        <Toggle
          id="alertSignal"
          label={t('alerts.signal')}
          description={t('alerts.signalDesc', { count: draft.signalLostMinutes })}
          checked={draft.alertSignalLost}
          onChange={(v) => set('alertSignalLost', v)}
        />
        <Toggle
          id="alertMocked"
          label={t('alerts.mocked')}
          description={t('alerts.mockedDesc')}
          checked={draft.alertMocked}
          onChange={(v) => set('alertMocked', v)}
        />
        <Toggle
          id="alertImmobile"
          label={t('alerts.immobile')}
          description={t('alerts.immobileDesc')}
          checked={draft.alertImmobileMinutes !== null}
          onChange={(v) => set('alertImmobileMinutes', v ? 45 : null)}
        />
        {draft.alertImmobileMinutes !== null && (
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberInput
              id="immobileMinutes"
              label={t('alerts.immobileSince')}
              value={draft.alertImmobileMinutes}
              min={15}
              max={480}
              suffix={t('units.minutes')}
              onChange={(v) => set('alertImmobileMinutes', v)}
            />
            <NumberInput
              id="immobileRadius"
              label={t('alerts.immobileRadius')}
              value={draft.alertImmobileRadiusM}
              min={30}
              max={2000}
              suffix={t('units.meters')}
              onChange={(v) => set('alertImmobileRadiusM', v)}
            />
          </div>
        )}
        <Toggle
          id="alertBattery"
          label={t('alerts.battery')}
          description={t('alerts.batteryDesc')}
          checked={draft.alertBatteryPercent !== null}
          onChange={(v) => set('alertBatteryPercent', v ? 15 : null)}
        />
        {draft.alertBatteryPercent !== null && (
          <NumberInput
            id="batteryPercent"
            label={t('alerts.batteryThreshold')}
            value={draft.alertBatteryPercent}
            min={5}
            max={50}
            suffix={t('units.percent')}
            onChange={(v) => set('alertBatteryPercent', v)}
          />
        )}
        <Toggle
          id="alertLate"
          label={t('alerts.late')}
          description={t('alerts.lateDesc')}
          checked={draft.alertStartTime !== null}
          onChange={(v) => set('alertStartTime', v ? '08:00' : null)}
        />
        {draft.alertStartTime !== null && (
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.alertStartTime)}>
                <FieldLabel htmlFor="startTime">{t('alerts.startTime')}</FieldLabel>
                <div>
                  <Input
                    id="startTime"
                    type="time"
                    className="w-32"
                    value={draft.alertStartTime}
                    onChange={(e) => set('alertStartTime', e.target.value)}
                  />
                </div>
              </Field>
              <NumberInput
                id="lateMinutes"
                label={t('alerts.lateAfter')}
                value={draft.alertLateMinutes}
                min={0}
                max={240}
                suffix={t('alerts.lateAfterSuffix')}
                onChange={(v) => set('alertLateMinutes', v)}
              />
            </div>
            <Field>
              <FieldLabel>{t('alerts.workdays')}</FieldLabel>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('alerts.workdays')}>
                {(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const).map((key, i) => {
                  const label = t(`alerts.days.${key}`)
                  const day = i + 1
                  const on = draft.alertWorkdays.includes(day)
                  return (
                    <Button
                      key={day}
                      type="button"
                      size="sm"
                      variant={on ? 'default' : 'outline'}
                      aria-pressed={on}
                      onClick={() =>
                        set('alertWorkdays', on ? draft.alertWorkdays.filter((d) => d !== day) : [...draft.alertWorkdays, day].sort())
                      }
                    >
                      {label}
                    </Button>
                  )
                })}
              </div>
            </Field>
          </div>
        )}
      </Section>
    </Page>
  )
}

/** Photos analysées ce mois-ci sur le quota de la formule (et le supplément accordé). */
/**
 * Photos au-delà du quota : analysées et facturées par lot de 100, si l'administrateur l'accepte.
 * Seulement quand la formule a un prix de lot (pas pendant l'essai ni sous l'ancien tarif).
 */
function PhotoAiOverage({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  const { t } = useTranslation('settings')
  const u = usePhotoAiUsage().data
  if (!u || u.lotPrice <= 0) return null
  return (
    <Toggle
      id="photoAiOverage"
      label={t('photoAi.overage')}
      description={t('photoAi.overageDesc', { price: formatMoney(u.lotPrice) })}
      checked={checked}
      onChange={onChange}
    />
  )
}

function PhotoAiQuota() {
  const { t } = useTranslation('settings')
  const usage = usePhotoAiUsage()
  const u = usage.data
  if (!u) return null
  const total = u.quota + u.bonus
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border p-3 text-sm">
      <div className="flex justify-between gap-2">
        <span>{t('photoAi.quotaTitle')}</span>
        <span className="font-medium tabular-nums">
          {u.used} / {total}
        </span>
      </div>
      <Progress value={total ? Math.min(100, (100 * u.used) / total) : 100} aria-label={t('photoAi.quotaAria')} />
      <p className="text-xs text-muted-foreground">
        {u.bonus > 0 ? t('photoAi.quotaBonus', { count: u.bonus }) : ''}
        {u.overQuota > 0 && t('photoAi.quotaOver', { count: u.overQuota, lots: Math.ceil(u.overQuota / 100) })}
        {u.overage ? t('photoAi.quotaOverageOn') : t('photoAi.quotaOverageOff')}
        {t('photoAi.quotaReset')}
      </p>
    </div>
  )
}
