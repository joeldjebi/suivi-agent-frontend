import type { MissionPay } from '@suivi/shared'
import type { TFunction } from 'i18next'
import { formatMoney } from '@/lib/subscription'
import { num, str, type Num } from './num'

/** `t` lié à n'importe quel namespace : les clés sont préfixées « payroll: ». */
type T = TFunction<string>

/** Saisie des conditions de rémunération (mission ou type de mission). */
export interface PayDraft {
  perForm: Num
  commission: Num
  lead: Num
  tiers: { threshold: Num; amount: Num }[]
}

export function draftFrom(pay?: MissionPay | null): PayDraft {
  return {
    perForm: str(pay?.perForm),
    commission: str(pay?.commissionPercent),
    lead: str(pay?.leadPerTeamForm),
    tiers: (pay?.objectiveBonus ?? []).map((t) => ({ threshold: str(t.thresholdPercent), amount: str(t.amount) })),
  }
}

export function payFromDraft(d: PayDraft): MissionPay {
  return {
    perForm: num(d.perForm),
    commissionPercent: num(d.commission),
    leadPerTeamForm: num(d.lead),
    objectiveBonus: d.tiers
      .filter((t) => num(t.threshold) !== null && num(t.amount) !== null)
      .map((t) => ({ thresholdPercent: num(t.threshold)!, amount: num(t.amount)! })),
  }
}

export function draftInvalid(d: PayDraft, t: T): string | null {
  const percent = num(d.commission)
  if (percent !== null && (percent < 0 || percent > 100)) return t('payroll:validation.commissionRange')
  return null
}

/** Lignes lisibles des conditions. */
export function describePay(pay: MissionPay, t: T, sum = true): string[] {
  const lines: string[] = []
  if (pay.perForm) lines.push(t('payroll:describePay.perForm', { amount: formatMoney(pay.perForm) }))
  if (sum && pay.commissionPercent)
    lines.push(t('payroll:describePay.commission', { percent: pay.commissionPercent.toLocaleString('fr-FR') }))
  for (const b of pay.objectiveBonus ?? [])
    lines.push(t('payroll:describePay.objectiveBonus', { amount: formatMoney(b.amount), percent: b.thresholdPercent }))
  if (pay.leadPerTeamForm) lines.push(t('payroll:describePay.teamLead', { amount: formatMoney(pay.leadPerTeamForm) }))
  return lines
}
