import { Role } from '@suivi/shared'
import { Ban } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { useMe } from '@/lib/auth'
import { Page } from './page'

/** Abonnement suspendu : seul l'abonnement reste accessible à l'administrateur. */
export function SuspendedScreen() {
  const { t } = useTranslation('shared')
  const { user } = useMe()
  return (
    <Page>
      <div
        role="alert"
        className="mx-auto mt-10 flex max-w-md flex-col items-center gap-3 rounded-lg border bg-card px-6 py-10 text-center"
      >
        <span className="flex size-12 items-center justify-center rounded-full bg-status-alert/10 text-status-alert">
          <Ban className="size-5" aria-hidden />
        </span>
        <h1 className="text-lg font-semibold">{t('suspended.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('suspended.body')}</p>
        {user.role === Role.Admin ? (
          <Button nativeButton={false} render={<Link to="/subscription" />}>
            {t('suspended.seeInvoices')}
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">{t('suspended.contactAdmin')}</p>
        )}
      </div>
    </Page>
  )
}
