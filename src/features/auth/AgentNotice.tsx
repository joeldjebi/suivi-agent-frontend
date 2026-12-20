import { Smartphone } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'
import { AuthLayout } from './AuthLayout'

/** Les agents utilisent l'app mobile ; la plateforme web est réservée à l'encadrement. */
export function AgentNotice() {
  const { t } = useTranslation('shared')
  const { logout } = useAuth()
  return (
    <AuthLayout title={t('agentNotice.title')} description={t('agentNotice.desc')} footer={null}>
      <div className="flex flex-col items-center gap-4 text-center">
        <Smartphone className="size-10 text-primary" aria-hidden />
        <p className="text-sm text-muted-foreground">{t('agentNotice.body')}</p>
        <Button variant="outline" className="w-full" onClick={() => void logout()}>
          {t('logout')}
        </Button>
      </div>
    </AuthLayout>
  )
}
