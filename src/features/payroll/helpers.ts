import type { PayGridComponents, PayRunStatus } from '@suivi/shared'
import type { TFunction } from 'i18next'
import { formatMoney } from '@/lib/subscription'
import type { PayRunDetail } from '@/lib/types'
import { csvCell } from '@/lib/csv'

/** `t` lié à n'importe quel namespace : les clés sont préfixées « payroll: ». */
type T = TFunction<string>

/** Résumé lisible d'une grille : « Fixe 50 000 · 3 000 / journée · 200 / formulaire… » */
export function describeGrid(c: PayGridComponents, t: T, currency = 'XOF'): string[] {
  const m = (n: number) => formatMoney(n, currency)
  const parts: string[] = []
  if (c.fixed) parts.push(t('payroll:grid.fixed', { amount: m(c.fixed) }))
  if (c.perDay?.amount)
    parts.push(
      t('payroll:grid.perDay', { amount: m(c.perDay.amount) }) +
        (c.perDay.minHours ? t('payroll:grid.perDayMinHours', { hours: c.perDay.minHours }) : '') +
        (c.perDay.requireInZone ? t('payroll:grid.perDayInZone') : ''),
    )
  if (c.perForm?.amount || Object.keys(c.perForm?.byType ?? {}).length)
    parts.push(c.perForm?.amount ? t('payroll:grid.perForm', { amount: m(c.perForm.amount) }) : t('payroll:grid.perFormByType'))
  if (c.commission?.percent) parts.push(t('payroll:grid.commission', { percent: c.commission.percent }))
  for (const b of c.objectiveBonus ?? [])
    parts.push(t('payroll:grid.objectiveBonus', { amount: m(b.amount), percent: b.thresholdPercent }))
  if (c.teamBonus?.perTeamDay) parts.push(t('payroll:grid.teamDay', { amount: m(c.teamBonus.perTeamDay) }))
  if (c.teamBonus?.perTeamForm) parts.push(t('payroll:grid.teamForm', { amount: m(c.teamBonus.perTeamForm) }))
  const d = c.deductions
  if (d?.perAutoClosedDay) parts.push(t('payroll:grid.dedClosed', { amount: m(d.perAutoClosedDay) }))
  if (d?.perRejectedForm) parts.push(t('payroll:grid.dedRejected', { amount: m(d.perRejectedForm) }))
  if (d?.perMockedDay) parts.push(t('payroll:grid.dedMocked', { amount: m(d.perMockedDay) }))
  if (c.cap) parts.push(t('payroll:grid.cap', { amount: m(c.cap) }))
  return parts
}

function download(name: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((v) => csvCell(v)).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

/** Fichier de paiement en masse (Mobile Money, banque) : numéro, nom, montant, référence. */
export function exportPayments(run: PayRunDetail, t: T) {
  const lines = run.lines.filter((l) => l.total > 0 && !l.paidAt)
  download(`paiements-${run.periodStart}.csv`, [
    [t('payroll:export.colNumber'), t('payroll:export.colName'), t('payroll:export.colAmount'), t('payroll:export.colCurrency'), t('payroll:export.colReference')],
    ...lines.map((l) => [l.phone ?? '', `${l.firstName} ${l.lastName}`, l.total, run.currency, t('payroll:export.paymentRef', { label: run.label })]),
  ])
}

/** Export détaillé pour le comptable (la paie légale reste hors de la plateforme). */
export function exportAccounting(run: PayRunDetail, t: T) {
  download(`remuneration-${run.periodStart}.csv`, [
    [
      t('payroll:export.colName'),
      t('payroll:export.colFirstName'),
      t('payroll:export.colRole'),
      t('payroll:export.colGroup'),
      t('payroll:export.colPeriod'),
      t('payroll:export.colGrid'),
      t('payroll:export.colDetail'),
      t('payroll:export.colGross'),
      t('payroll:export.colAdjustments'),
      t('payroll:export.colNet'),
      t('payroll:export.colPaidOn'),
      t('payroll:export.colReference'),
    ],
    ...run.lines.map((l) => [
      l.lastName,
      l.firstName,
      t(`common:roles.${l.role}`),
      l.groupName ?? '',
      run.label,
      l.gridName ?? t('payroll:export.noGrid'),
      l.items.map((i) => `${i.label} : ${i.amount}`).join(' | '),
      l.gross,
      l.adjustments,
      l.total,
      l.paidAt ? l.paidAt.slice(0, 10) : '',
      l.paymentReference ?? '',
    ]),
  ])
}

export const RUN_TONE: Record<PayRunStatus, 'paused' | 'info' | 'active'> = {
  draft: 'paused',
  validated: 'info',
  paid: 'active',
}
