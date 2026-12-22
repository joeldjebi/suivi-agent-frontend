import { AlertTriangle, Check, Copy, KeyRound, Loader2, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api'
import { formatPhone } from '@/lib/format'
import { useApiMutation } from '@/lib/queries'
import { usePendingAgents } from './outlets'

interface CreatedAgent {
  phone: string
  userId: string
  name: string
  /** Mot de passe provisoire, montré une seule fois ; null : compte existant */
  password: string | null
  outlets: number
  existing: boolean
}

interface CreateResult {
  created: CreatedAgent[]
  failed: { phone: string; code: string; reason: string }[]
}

/** Bandeau de la liste : des points de vente attendent le compte de leur commercial. */
export function PendingAgentsHint({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation('outlets')
  const pending = usePendingAgents()
  const agents = pending.data ?? []
  if (!agents.length) return null
  const outlets = agents.reduce((n, a) => n + a.outlets, 0)
  return (
    <div className="flex items-start gap-2 border-b bg-status-paused/5 px-3 py-2.5 text-sm">
      <UserPlus className="mt-0.5 size-4 shrink-0 text-status-paused" aria-hidden />
      <p className="flex-1">{t('pendingAgents.hint', { count: agents.length, outlets })}</p>
      <Button size="sm" variant="outline" onClick={onOpen}>
        {t('pendingAgents.open')}
      </Button>
    </div>
  )
}

interface Draft {
  selected: boolean
  firstName: string
  lastName: string
}

/**
 * « Créer ces agents » : un compte par commercial du fichier (son téléphone sert à se connecter),
 * puis ses points de vente lui sont rattachés. Les mots de passe provisoires ne sont montrés
 * qu'ici, une fois : à copier pour les transmettre.
 */
export function PendingAgentsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation('outlets')
  const pending = usePendingAgents(open)
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [result, setResult] = useState<CreateResult | null>(null)

  useEffect(() => {
    if (open) setResult(null)
  }, [open])
  useEffect(() => {
    if (!open || !pending.data) return
    setDrafts((current) =>
      Object.fromEntries(
        pending.data
          .filter((a) => a.phone)
          .map((a) => [
            a.phone!,
            current[a.phone!] ?? { selected: true, firstName: a.firstName, lastName: a.lastName },
          ]),
      ),
    )
  }, [open, pending.data])

  const agents = pending.data ?? []
  const withPhone = agents.filter((a) => a.phone)
  const withoutPhone = agents.filter((a) => !a.phone)
  const chosen = withPhone.filter((a) => drafts[a.phone!]?.selected)
  const invalid = chosen.some((a) => !drafts[a.phone!]?.firstName.trim())

  const create = useApiMutation(
    async () =>
      (
        await api.post<CreateResult>('/outlets/import/agents', {
          agents: chosen.map((a) => {
            const d = drafts[a.phone!]
            return { phone: a.phone, firstName: d.firstName.trim(), lastName: d.lastName.trim() || undefined }
          }),
        })
      ).data,
    { invalidate: [['outlets'], ['users']], onSuccess: setResult },
  )

  const update = (phone: string, patch: Partial<Draft>) =>
    setDrafts((d) => ({ ...d, [phone]: { ...d[phone], ...patch } }))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('pendingAgents.title')}</DialogTitle>
          <DialogDescription>{t('pendingAgents.desc')}</DialogDescription>
        </DialogHeader>
        {result ? (
          <CreatedList result={result} />
        ) : pending.isLoading ? (
          <Loader2 className="mx-auto animate-spin text-muted-foreground" aria-label={t('pendingAgents.loading')} />
        ) : agents.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('pendingAgents.none')}</p>
        ) : (
          <div className="flex flex-col gap-4">
            {withPhone.length > 0 && (
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-muted text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="w-8 px-3 py-2">
                        <span className="sr-only">{t('pendingAgents.colCreate')}</span>
                      </th>
                      <th className="px-2 py-2 font-medium">{t('pendingAgents.colLastName')}</th>
                      <th className="px-2 py-2 font-medium">{t('pendingAgents.colFirstName')}</th>
                      <th className="px-2 py-2 font-medium">{t('pendingAgents.colPhone')}</th>
                      <th className="px-3 py-2 text-right font-medium">{t('pendingAgents.colOutlets')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {withPhone.map((a) => {
                      const d = drafts[a.phone!]
                      if (!d) return null
                      const label = a.name ?? formatPhone(a.phone)
                      return (
                        <tr key={a.phone}>
                          <td className="px-3 py-1.5">
                            <Checkbox
                              checked={d.selected}
                              onCheckedChange={(on) => update(a.phone!, { selected: on === true })}
                              aria-label={t('pendingAgents.select', { name: label })}
                            />
                          </td>
                          {a.existingAgentId ? (
                            <td colSpan={2} className="px-2 py-1.5 text-muted-foreground">
                              {label} · {t('pendingAgents.existing')}
                            </td>
                          ) : (
                            <>
                              <td className="px-2 py-1.5">
                                <Input
                                  value={d.lastName}
                                  onChange={(e) => update(a.phone!, { lastName: e.target.value })}
                                  aria-label={t('pendingAgents.lastNameOf', { name: label })}
                                  className="h-8"
                                />
                              </td>
                              <td className="px-2 py-1.5">
                                <Input
                                  value={d.firstName}
                                  onChange={(e) => update(a.phone!, { firstName: e.target.value })}
                                  aria-label={t('pendingAgents.firstNameOf', { name: label })}
                                  aria-invalid={d.selected && !d.firstName.trim()}
                                  className="h-8"
                                />
                              </td>
                            </>
                          )}
                          <td className="px-2 py-1.5 whitespace-nowrap tabular-nums">{formatPhone(a.phone)}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{a.outlets}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {withoutPhone.length > 0 && (
              <section className="flex flex-col gap-1.5 rounded-md border border-status-paused/30 bg-status-paused/5 p-3 text-sm">
                <h3 className="flex items-center gap-2 font-medium text-status-paused">
                  <AlertTriangle className="size-4 shrink-0" aria-hidden />
                  {t('pendingAgents.noPhoneTitle', { count: withoutPhone.length })}
                </h3>
                <p className="text-muted-foreground">{t('pendingAgents.noPhoneDesc')}</p>
                <ul className="list-inside list-disc text-muted-foreground">
                  {withoutPhone.map((a) => (
                    <li key={a.name}>{t('pendingAgents.nameWithOutlets', { name: a.name, count: a.outlets })}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
        <DialogFooter>
          {result || !withPhone.length ? (
            <Button onClick={() => onOpenChange(false)}>{t('shared:close')}</Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {t('common:cancel')}
              </Button>
              <Button disabled={!chosen.length || invalid || create.isPending} onClick={() => create.mutate(undefined)}>
                {create.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <UserPlus aria-hidden />}
                {t('pendingAgents.create', { count: chosen.length })}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Comptes créés, avec leurs mots de passe provisoires à copier ; refus à part. */
function CreatedList({ result }: { result: CreateResult }) {
  const { t } = useTranslation('outlets')
  const [copied, setCopied] = useState(false)
  const fresh = result.created.filter((c) => c.password)
  const text = fresh
    .map((c) => t('pendingAgents.shareLine', { name: c.name, phone: formatPhone(c.phone), password: c.password }))
    .join('\n')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      toast.success(t('pendingAgents.copied'))
    } catch {
      toast.error(t('pendingAgents.copyFailed'))
    }
  }
  return (
    <div className="flex flex-col gap-3">
      {result.created.length > 0 && (
        <p className="text-sm">
          {t('pendingAgents.done', {
            count: result.created.length,
            outlets: result.created.reduce((n, c) => n + c.outlets, 0),
          })}
        </p>
      )}
      {fresh.length > 0 && (
        <>
          <p className="flex items-start gap-2 rounded-md border border-status-paused/30 bg-status-paused/5 p-3 text-sm">
            <KeyRound className="mt-0.5 size-4 shrink-0 text-status-paused" aria-hidden />
            {t('pendingAgents.passwordsOnce')}
          </p>
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">{t('pendingAgents.colAgent')}</th>
                  <th className="px-3 py-2 font-medium">{t('pendingAgents.colPhone')}</th>
                  <th className="px-3 py-2 font-medium">{t('pendingAgents.colPassword')}</th>
                  <th className="px-3 py-2 text-right font-medium">{t('pendingAgents.colOutlets')}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {fresh.map((c) => (
                  <tr key={c.phone}>
                    <td className="px-3 py-1.5">{c.name}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap tabular-nums">{formatPhone(c.phone)}</td>
                    <td className="px-3 py-1.5 font-mono">{c.password}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{c.outlets}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button variant="outline" className="self-start" onClick={copy}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            {t('pendingAgents.copyAll')}
          </Button>
        </>
      )}
      {result.created
        .filter((c) => c.existing)
        .map((c) => (
          <p key={c.phone} className="text-sm text-muted-foreground">
            {t('pendingAgents.attached', { phone: formatPhone(c.phone), count: c.outlets })}
          </p>
        ))}
      {result.failed.length > 0 && (
        <section className="flex flex-col gap-1.5 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <h3 className="flex items-center gap-2 font-medium text-destructive">
            <AlertTriangle className="size-4 shrink-0" aria-hidden />
            {t('pendingAgents.failed', { count: result.failed.length })}
          </h3>
          <ul className="list-inside list-disc">
            {result.failed.map((f) => (
              <li key={f.phone}>
                {formatPhone(f.phone)} : {f.code === 'NOT_AN_AGENT' ? t('pendingAgents.notAnAgent') : f.reason}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
