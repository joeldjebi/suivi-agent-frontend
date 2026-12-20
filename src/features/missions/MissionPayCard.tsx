import { Feature, ProgressMethod, Role } from '@suivi/shared'
import { Coins, Loader2, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { useApiMutation } from '@/lib/queries'
import { useFeature } from '@/lib/subscription'
import type { MissionDetail } from '@/lib/types'
import { PayFields } from '../payroll/PayFields'
import { describePay, draftFrom, draftInvalid, payFromDraft, type PayDraft } from '../payroll/pay-draft'

/**
 * Rémunération de la mission (formule Entreprise). Par défaut, chaque agent est payé selon sa
 * grille ; l'administrateur peut fixer des conditions propres, qui remplacent la grille ici.
 */
export function MissionPayCard({ mission }: { mission: MissionDetail }) {
  const { t } = useTranslation('missions')
  const { user } = useMe()
  const enabled = useFeature(Feature.Payroll)
  const [editing, setEditing] = useState(false)
  const admin = user.role === Role.Admin
  const sum = mission.progressMethod === ProgressMethod.FieldSum
  const typePay = mission.type.pay ?? null

  const clear = useApiMutation(() => api.delete(`/missions/${mission.id}/pay`), {
    success: typePay ? t('pay.clearedToType') : t('pay.clearedToGrid'),
    invalidate: [['missions'], ['pay']],
  })

  if (!enabled) return null
  if (!admin)
    return mission.hasOwnPay || mission.type.hasPay ? (
      <section className="flex flex-col gap-1 rounded-lg border bg-card p-4" aria-label={t('pay.title')}>
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Coins className="size-4 text-muted-foreground" aria-hidden /> {t('pay.title')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {mission.hasOwnPay ? t('pay.forAgentOwn') : t('pay.forAgentType', { name: mission.type.name })}
          {t('pay.forAgentSuffix')}
        </p>
      </section>
    ) : null

  // La mission, sinon son type, sinon la grille de chaque agent.
  const effective = mission.pay ?? typePay
  const lines = effective ? describePay(effective, t, sum) : []
  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-card p-4" aria-label={t('pay.title')}>
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Coins className="size-4 text-muted-foreground" aria-hidden /> {t('pay.title')}
      </h2>
      {effective ? (
        <>
          {lines.length ? (
            <ul className="flex flex-col gap-1 text-sm">
              {lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">{t('pay.nothingExtra')}</p>
          )}
          <p className="text-xs text-muted-foreground">
            {mission.pay ? t('pay.ownNote') : t('pay.typeNote', { name: mission.type.name })}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              {mission.pay ? t('pay.edit') : t('pay.ownConditions')}
            </Button>
            {mission.pay && (
              <Button size="sm" variant="ghost" disabled={clear.isPending} onClick={() => clear.mutate(undefined)}>
                <Undo2 aria-hidden /> {typePay ? t('pay.revertType') : t('pay.revertGrid')}
              </Button>
            )}
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{t('pay.gridNote', { name: mission.type.name })}</p>
          <Button size="sm" variant="outline" className="w-fit" onClick={() => setEditing(true)}>
            {t('pay.ownConditions')}
          </Button>
        </>
      )}
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          {editing && <PayForm mission={mission} sum={sum} onDone={() => setEditing(false)} />}
        </DialogContent>
      </Dialog>
    </section>
  )
}

function PayForm({ mission, sum, onDone }: { mission: MissionDetail; sum: boolean; onDone: () => void }) {
  const { t } = useTranslation('missions')
  // Point de départ : les conditions de la mission, sinon celles de son type.
  const [draft, setDraft] = useState<PayDraft>(() => draftFrom(mission.pay ?? mission.type.pay))
  const invalid = draftInvalid(draft, t)
  const save = useApiMutation(
    () => {
      const pay = payFromDraft(draft)
      return api.put(`/missions/${mission.id}/pay`, {
        ...pay,
        commissionPercent: sum ? pay.commissionPercent : null,
        leadPerTeamForm: mission.assigneeGroupId ? pay.leadPerTeamForm : null,
      })
    },
    { success: t('pay.savedToast'), invalidate: [['missions'], ['pay']], onSuccess: onDone },
  )

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('pay.formTitle')}</DialogTitle>
        <DialogDescription>{t('pay.formDesc', { title: mission.title })}</DialogDescription>
      </DialogHeader>
      <PayFields draft={draft} onChange={setDraft} commission={sum} lead={!!mission.assigneeGroupId} id="mp" />
      <DialogFooter>
        <Button variant="outline" onClick={onDone}>
          {t('cancel')}
        </Button>
        <Button disabled={!!invalid || save.isPending} onClick={() => save.mutate(undefined)}>
          {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
          {t('save')}
        </Button>
      </DialogFooter>
    </>
  )
}
