import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ImageUp, Loader2, MapPin, Phone, Play, Save, Smartphone, Target, Trash2, User } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Page, PageHeader, QueryState } from '@/components/app/page'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { api, session } from '@/lib/api'
import { useApiMutation } from '@/lib/queries'
import type { Branding } from '@/lib/types'
import { cn } from '@/lib/utils'

/** Couleurs proposées : contrastées et lisibles en plein soleil. */
const PRESETS = ['#2563EB', '#0F766E', '#15803D', '#B45309', '#B91C1C', '#7C3AED', '#0F172A', '#DB2777']

/** Contraste WCAG entre deux couleurs #RRGGBB. */
function contrast(a: string, b: string) {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (l1 + 0.05) / (l2 + 0.05)
}
const readableOn = (c: string) => (contrast(c, '#FFFFFF') >= contrast(c, '#0F172A') ? '#FFFFFF' : '#0F172A')
const isHex = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v)

/** Le logo est servi avec authentification : on le charge en blob pour l'aperçu. */
function useLogoObjectUrl(logoUrl: string | null) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!logoUrl) return
    let objectUrl: string | null = null
    let cancelled = false
    void fetch(logoUrl, { headers: { Authorization: `Bearer ${session.accessToken}` } })
      .then((r) => (r.ok ? r.blob() : null))
      .then((blob) => {
        if (cancelled || !blob) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [logoUrl])
  return logoUrl ? url : null
}

function PhonePreview({
  draft,
  logo,
}: {
  draft: { displayName: string; primaryColor: string; welcomeMessage: string }
  logo: string | null
}) {
  const { t } = useTranslation('branding')
  const color = isHex(draft.primaryColor) ? draft.primaryColor : '#2563EB'
  const on = readableOn(color)
  return (
    <figure className="mx-auto w-[280px]" aria-label={t('preview.aria')}>
      <div className="overflow-hidden rounded-[2.2rem] border-[6px] border-slate-900 bg-slate-50 shadow-xl">
        <div className="flex h-6 items-center justify-center bg-slate-900">
          <span className="h-1.5 w-16 rounded-full bg-slate-700" />
        </div>
        <div className="px-4 pt-4 pb-5" style={{ background: color, color: on }}>
          <div className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center overflow-hidden rounded-xl bg-white/90">
              {logo ? (
                <img src={logo} alt="" className="size-full object-contain p-0.5" />
              ) : (
                <MapPin className="size-4" style={{ color }} />
              )}
            </span>
            <span className="truncate text-sm font-semibold">{draft.displayName || t('preview.orgFallback')}</span>
          </div>
          <p className="mt-4 text-xs opacity-80">{t('preview.greeting')}</p>
          <p className="text-lg font-semibold">{t('preview.myDay')}</p>
        </div>
        <div className="-mt-3 space-y-3 px-3 pb-4">
          {draft.welcomeMessage && (
            <p className="rounded-xl bg-white p-3 text-[11px] leading-snug text-slate-600 shadow-sm">{draft.welcomeMessage}</p>
          )}
          <div className="rounded-xl bg-white p-3 shadow-sm">
            <p className="text-[10px] font-medium tracking-wide text-slate-500 uppercase">{t('preview.myZone')}</p>
            <p className="text-sm font-semibold text-slate-900">{t('preview.zoneSample')}</p>
            <p className="text-[11px] text-slate-500">{t('preview.zoneStatus')}</p>
          </div>
          <div
            className="flex h-12 items-center justify-center gap-2 rounded-xl text-sm font-semibold"
            style={{ background: color, color: on }}
          >
            <Play className="size-4" /> {t('preview.startDay')}
          </div>
          <div className="flex justify-around border-t pt-2 text-[10px] text-slate-500">
            <span className="flex flex-col items-center gap-0.5 font-semibold" style={{ color }}>
              <MapPin className="size-4" /> {t('preview.navDay')}
            </span>
            <span className="flex flex-col items-center gap-0.5">
              <Target className="size-4" /> {t('preview.navMissions')}
            </span>
            <span className="flex flex-col items-center gap-0.5">
              <User className="size-4" /> {t('preview.navProfile')}
            </span>
          </div>
        </div>
      </div>
      <figcaption className="mt-2 text-center text-xs text-muted-foreground">{t('preview.caption')}</figcaption>
    </figure>
  )
}

function BrandingForm({ branding }: { branding: Branding }) {
  const { t } = useTranslation('branding')
  const fileInput = useRef<HTMLInputElement>(null)
  const logo = useLogoObjectUrl(branding.logoUrl)
  const [draft, setDraft] = useState({
    displayName: branding.displayName,
    primaryColor: branding.primaryColor,
    welcomeMessage: branding.welcomeMessage ?? '',
    supportPhone: branding.supportPhone ?? '',
  })
  const set = (k: keyof typeof draft, v: string) => setDraft((d) => ({ ...d, [k]: v }))
  const validColor = isHex(draft.primaryColor)
  const lowContrast = validColor && contrast(draft.primaryColor, '#F8FAFC') < 3

  const save = useApiMutation(
    () =>
      api.patch('/branding', {
        displayName: draft.displayName,
        primaryColor: draft.primaryColor,
        welcomeMessage: draft.welcomeMessage,
        supportPhone: draft.supportPhone,
      }),
    { success: t('toast.saved'), invalidate: [['branding']] },
  )
  const upload = useApiMutation(
    (file: File) => {
      const form = new FormData()
      form.append('file', file)
      return api.put('/branding/logo', form)
    },
    { success: t('toast.logoUpdated'), invalidate: [['branding']] },
  )
  const removeLogo = useApiMutation(() => api.delete('/branding/logo'), { success: t('toast.logoRemoved'), invalidate: [['branding']] })

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="flex flex-col gap-5 rounded-lg border bg-card p-4 md:p-5">
        <Field>
          <FieldLabel>{t('form.logo')}</FieldLabel>
          <div className="flex items-center gap-3">
            <span className="flex size-16 items-center justify-center overflow-hidden rounded-xl border bg-muted">
              {logo ? (
                <img src={logo} alt={t('form.logoAlt')} className="size-full object-contain p-1" />
              ) : (
                <ImageUp className="size-5 text-muted-foreground" aria-hidden />
              )}
            </span>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled={upload.isPending} onClick={() => fileInput.current?.click()}>
                {upload.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <ImageUp aria-hidden />}
                {branding.logoUrl ? t('form.replace') : t('form.addLogo')}
              </Button>
              {branding.logoUrl && (
                <Button variant="ghost" size="sm" disabled={removeLogo.isPending} onClick={() => removeLogo.mutate(undefined)}>
                  <Trash2 aria-hidden /> {t('form.removeLogo')}
                </Button>
              )}
            </div>
            <input
              ref={fileInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              aria-label={t('form.logoInputAria')}
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) upload.mutate(file)
                e.target.value = ''
              }}
            />
          </div>
          <FieldDescription>{t('form.logoHint')}</FieldDescription>
        </Field>

        <Field>
          <FieldLabel htmlFor="b-name">{t('form.displayName')}</FieldLabel>
          <Input id="b-name" maxLength={40} value={draft.displayName} onChange={(e) => set('displayName', e.target.value)} />
          <FieldDescription>{t('form.displayNameHint')}</FieldDescription>
        </Field>

        <Field data-invalid={!validColor}>
          <FieldLabel htmlFor="b-color">{t('form.primaryColor')}</FieldLabel>
          <div className="flex flex-wrap items-center gap-2">
            {PRESETS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={t('form.colorAria', { color: c })}
                aria-pressed={draft.primaryColor.toUpperCase() === c}
                onClick={() => set('primaryColor', c)}
                className={cn(
                  'size-9 rounded-full border-2 border-white shadow ring-offset-2 transition-shadow',
                  draft.primaryColor.toUpperCase() === c && 'ring-2 ring-foreground',
                )}
                style={{ background: c }}
              />
            ))}
            <label className="flex items-center gap-2">
              <input
                type="color"
                aria-label={t('form.customColorAria')}
                value={validColor ? draft.primaryColor : '#2563eb'}
                onChange={(e) => set('primaryColor', e.target.value.toUpperCase())}
                className="size-9 cursor-pointer rounded-full border bg-transparent"
              />
            </label>
            <Input
              id="b-color"
              className="w-28 font-mono uppercase"
              value={draft.primaryColor}
              aria-invalid={!validColor}
              onChange={(e) => set('primaryColor', e.target.value)}
            />
          </div>
          {!validColor ? (
            <FieldDescription className="text-destructive">{t('form.colorFormat')}</FieldDescription>
          ) : lowContrast ? (
            <p className="flex items-center gap-1.5 text-sm text-status-paused">
              <AlertTriangle className="size-4" aria-hidden /> {t('form.lowContrast')}
            </p>
          ) : (
            <FieldDescription>{t('form.colorHint')}</FieldDescription>
          )}
        </Field>

        <Field>
          <FieldLabel htmlFor="b-welcome">{t('form.welcome')}</FieldLabel>
          <Textarea
            id="b-welcome"
            rows={2}
            maxLength={160}
            value={draft.welcomeMessage}
            onChange={(e) => set('welcomeMessage', e.target.value)}
          />
          <FieldDescription>{t('form.welcomeHint', { count: draft.welcomeMessage.length })}</FieldDescription>
        </Field>

        <Field>
          <FieldLabel htmlFor="b-phone">{t('form.phone')}</FieldLabel>
          <div className="relative sm:w-64">
            <Phone className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              id="b-phone"
              type="tel"
              className="pl-8"
              value={draft.supportPhone}
              onChange={(e) => set('supportPhone', e.target.value)}
              placeholder="+225 07 00 00 00 00"
            />
          </div>
          <FieldDescription>{t('form.phoneHint')}</FieldDescription>
        </Field>

        <div className="flex justify-end">
          <Button disabled={!validColor || save.isPending} onClick={() => save.mutate(undefined)}>
            {save.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
            {t('common:save')}
          </Button>
        </div>
      </div>
      <PhonePreview draft={draft} logo={logo} />
    </div>
  )
}

export function BrandingPage() {
  const { t } = useTranslation('branding')
  const query = useQuery({ queryKey: ['branding'], queryFn: async () => (await api.get<Branding>('/branding')).data })
  return (
    <Page>
      <PageHeader
        title={t('page.title')}
        description={t('page.desc')}
        actions={
          <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            <Smartphone className="size-4" aria-hidden /> {t('page.platforms')}
          </span>
        }
      />
      <QueryState query={query}>{query.data && <BrandingForm key={query.data.version} branding={query.data} />}</QueryState>
    </Page>
  )
}
