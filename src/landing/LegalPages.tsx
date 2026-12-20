import type { PublicLanding } from '@suivi/shared'
import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

/** Nom et adresse de contact réglés dans la console éditeur (repli si indisponibles). */
function useContact() {
  const query = useQuery({
    queryKey: ['public', 'landing'],
    queryFn: async () => (await axios.get<PublicLanding>('/api/public/landing')).data,
    retry: false,
  })
  const name = query.data?.content.brand.name || 'PerformX'
  const emails = query.data?.content.footer.emails ?? []
  const phones = query.data?.content.footer.phones ?? []
  return { name, emails, phones }
}

function LegalLayout({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation('legal')
  const { name } = useContact()
  useEffect(() => {
    const previous = document.title
    document.title = `${title} · ${name}`
    return () => {
      document.title = previous
    }
  }, [title, name])
  return (
    <div className="min-h-svh bg-white text-[#1d1d1f]">
      <header className="border-b border-black/10 px-5 py-4">
        <div className="mx-auto max-w-[760px]">
          <Link to="/" className="text-[15px] font-semibold tracking-tight">
            {name}
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-[760px] px-5 py-10 text-[15px] leading-relaxed text-[#424245] [&_h2]:mt-9 [&_h2]:mb-3 [&_h2]:text-[20px] [&_h2]:font-semibold [&_h2]:text-[#1d1d1f] [&_li]:mt-1.5 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
        <h1 className="text-[32px] leading-tight font-semibold tracking-tight text-[#1d1d1f]">{title}</h1>
        <p className="text-[13px] text-[#6e6e73]">{t('updatedLabel', { date: t('updated') })}</p>
        {children}
      </main>
    </div>
  )
}

function ContactLine() {
  const { t } = useTranslation('legal')
  const { emails } = useContact()
  if (emails.length === 0) return <span>{t('contactFallback')}</span>
  return (
    <>
      {emails.map((email, i) => (
        <span key={email}>
          {i > 0 && (i === emails.length - 1 ? t('sepOr') : t('sepComma'))}
          <a href={`mailto:${email}`} className="font-medium text-[#1d1d1f] underline">
            {email}
          </a>
        </span>
      ))}
    </>
  )
}

/** Politique de confidentialité de l'application mobile et de l'espace web. */
export function PrivacyPage() {
  const { t } = useTranslation('legal')
  const { name } = useContact()
  const sharing = t('privacy.sharing', { returnObjects: true }) as string[]
  const permissions = t('privacy.permissions', { returnObjects: true }) as string[]
  return (
    <LegalLayout title={t('privacy.title')}>
      <p>{t('privacy.intro', { name })}</p>

      <h2>{t('privacy.responsibleTitle')}</h2>
      <p>{t('privacy.responsibleText', { name })}</p>

      <h2>{t('privacy.collectedTitle')}</h2>
      <ul>
        <li>
          <strong>{t('privacy.identityLabel')}</strong> : {t('privacy.identityText')}
        </li>
        <li>
          <strong>{t('privacy.positionLabel')}</strong> : {t('privacy.positionText')}
        </li>
        <li>
          <strong>{t('privacy.photosLabel')}</strong> : {t('privacy.photosText')}
        </li>
        <li>
          <strong>{t('privacy.workLabel')}</strong> : {t('privacy.workText')}
        </li>
        <li>
          <strong>{t('privacy.deviceLabel')}</strong> : {t('privacy.deviceText')}
        </li>
      </ul>

      <h2>{t('privacy.useTitle')}</h2>
      <p>{t('privacy.useText')}</p>
      <p>{t('privacy.noAds')}</p>

      <h2>{t('privacy.sharingTitle')}</h2>
      <ul>
        {sharing.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p>{t('privacy.sharingNote')}</p>

      <h2>{t('privacy.retentionTitle')}</h2>
      <p>{t('privacy.retentionText')}</p>

      <h2>{t('privacy.securityTitle')}</h2>
      <p>{t('privacy.securityText')}</p>

      <h2>{t('privacy.rightsTitle')}</h2>
      <p>
        {t('privacy.rightsBefore')}
        <ContactLine />
        {t('privacy.rightsAfter')}
      </p>
      <p>
        {t('privacy.deleteBefore')}
        <Link to="/suppression-compte" className="font-medium text-[#1d1d1f] underline">
          {t('privacy.deleteLink')}
        </Link>
        .
      </p>

      <h2>{t('privacy.permissionsTitle')}</h2>
      <ul>
        {permissions.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p>{t('privacy.permissionsNote')}</p>
    </LegalLayout>
  )
}

/** Demande de suppression du compte et des données (exigée par les stores). */
export function AccountDeletionPage() {
  const { t } = useTranslation('legal')
  const { name } = useContact()
  const deleted = t('deletion.deleted', { returnObjects: true }) as string[]
  return (
    <LegalLayout title={t('deletion.title')}>
      <p>{t('deletion.intro', { name })}</p>

      <h2>{t('deletion.howTitle')}</h2>
      <ul>
        <li>
          <strong>{t('deletion.structureLabel')}</strong> : {t('deletion.structureText')}
        </li>
        <li>
          <strong>{t('deletion.usLabel')}</strong> : {t('deletion.usBefore')}
          <ContactLine />
          {t('deletion.usAfter')}
        </li>
      </ul>

      <h2>{t('deletion.deletedTitle')}</h2>
      <ul>
        {deleted.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>

      <h2>{t('deletion.keptTitle')}</h2>
      <p>{t('deletion.keptText')}</p>
    </LegalLayout>
  )
}

/** Assistance : contact et réponses aux questions fréquentes (URL d'assistance des stores). */
export function SupportPage() {
  const { t } = useTranslation('legal')
  const { name, phones } = useContact()
  return (
    <LegalLayout title={t('support.title')}>
      <p>{t('support.intro', { name })}</p>

      <h2>{t('support.contactTitle')}</h2>
      <ul>
        <li>
          {t('support.emailLabel')}
          <ContactLine />
        </li>
        {phones.map((phone) => (
          <li key={phone}>
            {t('support.phoneLabel')}
            <a href={`tel:${phone.replace(/\s/g, '')}`} className="font-medium text-[#1d1d1f] underline">
              {phone}
            </a>
          </li>
        ))}
        <li>{t('support.admins')}</li>
      </ul>

      <h2>{t('support.faqTitle')}</h2>
      <p>
        <strong>{t('support.q1')}</strong> {t('support.a1')}
      </p>
      <p>
        <strong>{t('support.q2')}</strong> {t('support.a2')}
      </p>
      <p>
        <strong>{t('support.q3')}</strong> {t('support.a3', { name })}
      </p>
      <p>
        <strong>{t('support.q4')}</strong> {t('support.a4', { name })}
      </p>
      <p>
        <strong>{t('support.q5')}</strong> {t('support.a5')}
      </p>

      <h2>{t('support.linksTitle')}</h2>
      <ul>
        <li>
          <Link to="/confidentialite" className="font-medium text-[#1d1d1f] underline">
            {t('support.linkPrivacy')}
          </Link>
        </li>
        <li>
          <Link to="/suppression-compte" className="font-medium text-[#1d1d1f] underline">
            {t('support.linkDeletion')}
          </Link>
        </li>
      </ul>
    </LegalLayout>
  )
}
