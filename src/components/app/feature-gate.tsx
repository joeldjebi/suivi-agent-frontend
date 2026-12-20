import { Role, type Feature } from '@suivi/shared'
import { Lock } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { useMe } from '@/lib/auth'
import { Page } from './page'

/** Page réservée à une formule : sinon, explication et accès aux formules. */
export function FeatureGate({ feature: required, children }: { feature: Feature | Feature[]; children: ReactNode }) {
  const { t } = useTranslation('subscription')
  const { user, subscription } = useMe()
  // Page commune à plusieurs modules : l'un d'eux suffit.
  const list = Array.isArray(required) ? required : [required]
  if (list.some((f) => subscription.features.includes(f))) return children
  const feature = list[0]
  const upgrade = subscription.upgrades?.[feature]
  return (
    <Page>
      <div className="mx-auto mt-10 flex max-w-md flex-col items-center gap-3 rounded-lg border bg-card px-6 py-10 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Lock className="size-5" aria-hidden />
        </span>
        <h1 className="text-lg font-semibold">{t(`common:feature.${feature}`)}</h1>
        <p className="text-sm text-muted-foreground">
          {upgrade ? (
            <>
              {t('gate.upgradeIncluded')} <strong>{upgrade.name}</strong>.
            </>
          ) : (
            t('gate.notIncluded')
          )}{' '}
          {t('gate.yourPlan', { plan: subscription.planName })}
        </p>
        {user.role === Role.Admin ? (
          <Button nativeButton={false} render={<Link to="/subscription" />}>
            {t('gate.seePlans')}
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">{t('gate.askAdmin')}</p>
        )}
      </div>
    </Page>
  )
}
