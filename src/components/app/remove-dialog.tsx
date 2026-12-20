import { useQuery } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import { AlertTriangle, Archive, Loader2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api'
import { useApiMutation } from '@/lib/queries'
import type { QueryKey } from '@tanstack/react-query'

interface ImpactResponse {
  impact: Record<string, number>
  requiresForce: boolean
}

export interface RemoveTarget {
  /** Nom affiché et à saisir pour confirmer une suppression en cascade */
  name: string
  isActive: boolean
}

export interface RemoveConfig {
  /** « la zone », « le groupe »… */
  noun: string
  /** Ex. : /zones/123 — sert pour /impact, PATCH et DELETE */
  url: string
  /** Effet de la désactivation, en une phrase */
  deactivateEffect: string
  deactivateLabel?: string
  /** Conséquence de la suppression, par type de données liées */
  impactLabels: Record<string, string>
  invalidate: QueryKey[]
  onRemoved?: () => void
}

/**
 * Opération critique : la désactivation (réversible) est proposée d'abord ;
 * la suppression définitive détaille ce qu'elle emporte et se confirme en saisissant le nom.
 */
export function RemoveDialog({
  target,
  config,
  onOpenChange,
}: {
  target: RemoveTarget | null
  config: RemoveConfig | null
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={!!target && !!config} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {target && config && <RemoveContent target={target} config={config} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function RemoveContent({ target, config, onDone }: { target: RemoveTarget; config: RemoveConfig; onDone: () => void }) {
  const { t } = useTranslation('shared')
  const [step, setStep] = useState<'choose' | 'delete'>(target.isActive ? 'choose' : 'delete')
  const [typed, setTyped] = useState('')
  const impact = useQuery({
    queryKey: ['impact', config.url],
    queryFn: async () => (await api.get<ImpactResponse>(`${config.url}/impact`)).data,
  })

  const deactivate = useApiMutation(() => api.patch(config.url, { isActive: false }), {
    success: t('remove.deactivateToast', { name: target.name }),
    invalidate: config.invalidate,
    onSuccess: onDone,
  })
  const remove = useApiMutation(() => api.delete(config.url, { params: { force: impact.data?.requiresForce || undefined } }), {
    success: t('remove.removeToast', { name: target.name }),
    invalidate: config.invalidate,
    onSuccess: () => {
      onDone()
      config.onRemoved?.()
    },
  })

  const linked = Object.entries(impact.data?.impact ?? {}).filter(([, n]) => n > 0)
  const needsTyping = !!impact.data?.requiresForce
  const confirmed = !needsTyping || typed.trim() === target.name.trim()

  if (step === 'choose') {
    return (
      <>
        <DialogHeader>
          <DialogTitle>{t('remove.chooseTitle', { noun: config.noun, name: target.name })}</DialogTitle>
          <DialogDescription>{t('remove.chooseDesc')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => deactivate.mutate(undefined)}
            disabled={deactivate.isPending}
            className="flex items-start gap-3 rounded-lg border-2 border-primary/30 bg-primary/5 p-3 text-left transition-colors hover:border-primary/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60"
          >
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
              {deactivate.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Archive className="size-4" aria-hidden />}
            </span>
            <span>
              <span className="flex items-center gap-2 font-medium">
                {config.deactivateLabel ?? t('remove.deactivate')}
                <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[11px] font-semibold text-primary">
                  {t('remove.recommended')}
                </span>
              </span>
              <span className="mt-0.5 block text-sm text-muted-foreground">
                {config.deactivateEffect} {t('remove.deactivateEffectSuffix')}
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setStep('delete')}
            className="flex items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:border-destructive/40 hover:bg-destructive/5 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-destructive/10 text-destructive">
              <Trash2 className="size-4" aria-hidden />
            </span>
            <span>
              <span className="font-medium">{t('remove.deleteForever')}</span>
              <span className="mt-0.5 block text-sm text-muted-foreground">{t('remove.deleteDesc')}</span>
            </span>
          </button>
        </div>
        <div className="flex justify-end">
          <Button variant="outline" onClick={onDone}>
            {t('common:cancel')}
          </Button>
        </div>
      </>
    )
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('remove.deleteTitle', { noun: config.noun, name: target.name })}</DialogTitle>
        <DialogDescription>{t('remove.irreversible')}</DialogDescription>
      </DialogHeader>
      {impact.isPending ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden /> {t('remove.analyzing')}
        </p>
      ) : linked.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('remove.noLinked')}</p>
      ) : (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
          <p className="flex items-center gap-2 text-sm font-medium text-destructive">
            <AlertTriangle className="size-4" aria-hidden /> {t('remove.cascade')}
          </p>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {linked.map(([key, count]) => (
              <li key={key} className="flex gap-2">
                <span className="w-12 shrink-0 text-right font-semibold tabular-nums">{count.toLocaleString('fr-FR')}</span>
                <span>{config.impactLabels[key] ?? t('remove.linkedFallback')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {needsTyping && (
        <Field>
          <FieldLabel htmlFor="confirm-name">{t('remove.confirmLabel', { name: target.name })}</FieldLabel>
          <Input id="confirm-name" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
          <FieldDescription>{t('remove.confirmHint')}</FieldDescription>
        </Field>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={target.isActive ? () => setStep('choose') : onDone}>
          {target.isActive ? t('remove.back') : t('common:cancel')}
        </Button>
        <Button
          className="bg-destructive text-white hover:bg-destructive/90"
          disabled={impact.isPending || !confirmed || remove.isPending}
          onClick={() => remove.mutate(undefined)}
        >
          {remove.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Trash2 aria-hidden />}
          {t('remove.deleteForever')}
        </Button>
      </div>
    </>
  )
}

/** Libellés des conséquences, par entité (alignés sur les réponses /impact de l'API), traduits. */
export function impactLabels(t: TFunction<string>) {
  return {
    zone: {
      requests: t('shared:impact.zone.requests'),
      days: t('shared:impact.zone.days'),
      groups: t('shared:impact.zone.groups'),
    },
    group: {
      agents: t('shared:impact.group.agents'),
      missions: t('shared:impact.group.missions'),
      zones: t('shared:impact.group.zones'),
    },
    user: {
      days: t('shared:impact.user.days'),
      positions: t('shared:impact.user.positions'),
      submissions: t('shared:impact.user.submissions'),
      missions: t('shared:impact.user.missions'),
      ledGroups: t('shared:impact.user.ledGroups'),
    },
    missionType: { missions: t('shared:impact.missionType.missions') },
    mission: { submissions: t('shared:impact.mission.submissions') },
  }
}
