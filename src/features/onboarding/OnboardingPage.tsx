import { Feature, OnboardingStep, type OnboardingState, type OnboardingStepState } from '@suivi/shared'
import type { TFunction } from 'i18next'
import { BookOpen, Check, CircleCheckBig, EyeOff, LifeBuoy, PartyPopper, Undo2, Wand2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Page, PageHeader, QueryState } from '@/components/app/page'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { onboardingKey, useOnboarding } from '@/lib/onboarding'
import { useApiMutation } from '@/lib/queries'
import { cn } from '@/lib/utils'

interface StepCopy {
  title: string
  description: string
  /** Ce qu'il faut avoir sous la main (étape des prérequis) */
  checklist?: string[]
  action?: { to: string; label: string }
  help?: string
}

function copyOf(key: OnboardingStep, teamLeads: boolean, t: TFunction<string>): StepCopy {
  const tr = (suffix: string) => t(`onboarding:step.${key}.${suffix}`)
  switch (key) {
    case OnboardingStep.Prerequisites:
      return {
        title: tr('title'),
        description: tr('description'),
        checklist: t('onboarding:step.prerequisites.checklist', { returnObjects: true }) as string[],
        action: { to: '/help/prerequis', label: tr('action') },
      }
    case OnboardingStep.Settings:
      return { title: tr('title'), description: tr('description'), action: { to: '/settings', label: tr('action') }, help: 'parametres' }
    case OnboardingStep.Zones:
      return { title: tr('title'), description: tr('description'), action: { to: '/zones', label: tr('action') }, help: 'zones' }
    case OnboardingStep.Teams:
      return {
        title: tr('title'),
        description: tr('description'),
        action: teamLeads
          ? { to: '/team-leads', label: t('onboarding:step.teams.actionLead') }
          : { to: '/groups', label: t('onboarding:step.teams.actionGroup') },
        help: 'equipes-et-comptes',
      }
    case OnboardingStep.Agents:
      return { title: tr('title'), description: tr('description'), action: { to: '/users', label: tr('action') }, help: 'equipes-et-comptes' }
    case OnboardingStep.Missions:
      return { title: tr('title'), description: tr('description'), action: { to: '/mission-types', label: tr('action') }, help: 'missions' }
    case OnboardingStep.Payroll:
      return { title: tr('title'), description: tr('description'), action: { to: '/pay', label: tr('action') }, help: 'remuneration' }
    case OnboardingStep.App:
      return { title: tr('title'), description: tr('description'), action: { to: '/users', label: tr('action') }, help: 'application-agent' }
    case OnboardingStep.FirstDay:
      return { title: tr('title'), description: tr('description'), action: { to: '/map', label: tr('action') }, help: 'carte-temps-reel' }
  }
}

/**
 * Guide « Bien démarrer » : les étapes de mise en route de la structure, cochées d'après
 * ses données, avec un accès direct à chaque écran et à l'article d'aide correspondant.
 */
export function OnboardingPage() {
  const { t } = useTranslation('onboarding')
  const { subscription } = useMe()
  const query = useOnboarding()
  const update = useApiMutation((body: { step?: OnboardingStep; done?: boolean; dismissed?: boolean }) => api.patch('/onboarding', body), {
    invalidate: [onboardingKey],
  })
  const teamLeads = subscription.features.includes(Feature.TeamLeads)

  return (
    <Page>
      <PageHeader
        title={t('page.title')}
        description={t('page.desc')}
        actions={
          query.data && (
            <Button variant="outline" disabled={update.isPending} onClick={() => update.mutate({ dismissed: !query.data.dismissed })}>
              {query.data.dismissed ? <Undo2 aria-hidden /> : <EyeOff aria-hidden />}
              {query.data.dismissed ? t('showInMenu') : t('hideFromMenu')}
            </Button>
          )
        }
      />
      <Link
        to="/setup"
        className="flex flex-col gap-3 rounded-xl border-2 border-primary/30 bg-primary/5 p-4 transition-colors hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:flex-row sm:items-center"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Wand2 className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{t('wizard.title')}</span>
          <span className="block text-sm text-muted-foreground">{t('wizard.desc')}</span>
        </span>
        <span className="text-sm font-medium text-primary">{t('wizard.launch')}</span>
      </Link>
      <QueryState query={query}>
        {query.data && (
          <Steps state={query.data} teamLeads={teamLeads} busy={update.isPending} onCheck={(step, done) => update.mutate({ step, done })} />
        )}
      </QueryState>
    </Page>
  )
}

function Steps({
  state,
  teamLeads,
  busy,
  onCheck,
}: {
  state: OnboardingState
  teamLeads: boolean
  busy: boolean
  onCheck: (step: OnboardingStep, done: boolean) => void
}) {
  const { t } = useTranslation('onboarding')
  const done = state.steps.filter((s) => s.done).length
  const total = state.steps.length
  const next = state.steps.find((s) => !s.done)?.key
  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:p-5" aria-label={t('progress.aria')}>
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm font-medium">{state.completed ? t('progress.ready') : t('progress.count', { done, total })}</p>
          <p className="text-sm text-muted-foreground tabular-nums">{Math.round((done / total) * 100)} %</p>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          aria-label={t('progress.stepsDone')}
        >
          <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${(done / total) * 100}%` }} />
        </div>
        {state.completed && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <PartyPopper className="size-4 text-primary" aria-hidden />
            {t('progress.allDone')}
          </p>
        )}
      </section>

      <ol className="flex flex-col gap-3">
        {state.steps.map((step, i) => (
          <StepCard
            key={step.key}
            index={i + 1}
            step={step}
            copy={copyOf(step.key, teamLeads, t)}
            current={step.key === next}
            busy={busy}
            onCheck={onCheck}
          />
        ))}
      </ol>

      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
        <LifeBuoy className="size-4" aria-hidden />
        {t('help.needHand')}
        <Link to="/support" className="font-medium text-primary underline-offset-2 hover:underline">
          {t('help.writeUs')}
        </Link>
      </p>
    </div>
  )
}

function StepCard({
  index,
  step,
  copy,
  current,
  busy,
  onCheck,
}: {
  index: number
  step: OnboardingStepState
  copy: StepCopy
  current: boolean
  busy: boolean
  onCheck: (step: OnboardingStep, done: boolean) => void
}) {
  const { t } = useTranslation('onboarding')
  return (
    <li
      className={cn(
        'flex gap-4 rounded-xl border bg-card p-4 sm:p-5',
        current && 'border-primary/50 ring-3 ring-primary/10',
        step.done && 'bg-muted/30',
      )}
      aria-current={current ? 'step' : undefined}
    >
      <span
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold tabular-nums',
          step.done
            ? 'border-status-active bg-status-active text-white'
            : current
              ? 'border-primary text-primary'
              : 'text-muted-foreground',
        )}
      >
        {step.done ? <Check className="size-4" aria-label={t('card.done')} /> : index}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <h2 className={cn('font-medium', step.done && 'text-muted-foreground')}>{copy.title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{copy.description}</p>
        </div>
        {copy.checklist && !step.done && (
          <ul className="flex flex-col gap-1 text-sm">
            {copy.checklist.map((item) => (
              <li key={item} className="flex gap-2">
                <CircleCheckBig className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {copy.action && (
            <LinkButton to={copy.action.to} primary={current}>
              {copy.action.label}
            </LinkButton>
          )}
          {step.manual &&
            (step.done ? (
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => onCheck(step.key, false)}>
                <Undo2 aria-hidden /> {t('card.cancel')}
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled={busy} onClick={() => onCheck(step.key, true)}>
                <Check aria-hidden /> {t('card.markDone')}
              </Button>
            ))}
          {copy.help && (
            <Link
              to={`/help/${copy.help}`}
              className="inline-flex h-8 items-center gap-1.5 px-2 text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              <BookOpen className="size-3.5" aria-hidden /> {t('card.help')}
            </Link>
          )}
        </div>
      </div>
    </li>
  )
}

function LinkButton({ to, primary, children }: { to: string; primary: boolean; children: ReactNode }) {
  return (
    <Button size="sm" variant={primary ? 'default' : 'outline'} nativeButton={false} render={<Link to={to} />}>
      {children}
    </Button>
  )
}
