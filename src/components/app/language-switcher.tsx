import { Locale } from '@suivi/shared'
import { Check, Globe } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useLanguage } from '@/lib/use-language'

const LABEL_KEY: Record<Locale, string> = {
  [Locale.Fr]: 'french',
  [Locale.En]: 'english',
}

/** Change la langue de l'interface. Fonctionne connecté ou non. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { t } = useTranslation('common')
  const { current, change, locales } = useLanguage()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="sm" className={className} aria-label={t('language')} />
        }
      >
        <Globe aria-hidden />
        <span className="uppercase">{current}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {locales.map((locale) => (
          <DropdownMenuItem key={locale} onClick={() => void change(locale)}>
            <Check aria-hidden className={locale === current ? 'opacity-100' : 'opacity-0'} />
            {t(LABEL_KEY[locale])}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
