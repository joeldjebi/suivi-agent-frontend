import type { Packaging } from '@suivi/shared'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ClipboardList } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyState, Page, PageHeader, QueryState } from '@/components/app/page'
import { PeriodPicker } from '@/components/app/period-picker'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api } from '@/lib/api'
import { formatNumber } from '@/lib/format'
import { usePeriod } from '@/lib/period'
import { formatMoney } from '@/lib/subscription'
import { formatQuantity, productName } from '../products/products'

interface FormUsage {
  id: string
  name: string
  submissions: number
  outlets: number
}

type FieldStats =
  | { kind: 'number'; answered: number; sum: number; avg: number | null; min: number | null; max: number | null }
  | { kind: 'boolean'; answered: number; yes: number; no: number; yesRate: number | null }
  | { kind: 'select'; answered: number; options: { value: string; count: number }[] }
  | { kind: 'photo'; answered: number }
  | { kind: 'products'; answered: number; products: ProductStats[] }
  | { kind: 'text'; answered: number }

interface ProductStats {
  productId: string
  name: string
  format: string | null
  own: boolean
  unit: string
  packagings: Packaging[]
  checked: number
  stockouts: number
  avgStock: number | null
  avgPrice: number | null
  sold: number
}

interface FormStats {
  form: { id: string; name: string }
  submissions: number
  outlets: number
  fields: { key: string; label: string; type: string; stats: FieldStats }[]
  purchases: PurchaseStats | null
}

/** Indicateurs de ventes d'un formulaire qui porte un relevé « Achats » (calculés par le serveur). */
interface PurchaseStats {
  fieldKey: string
  buyers: number
  newClients: number
  total: number
  avgPerBuyer: number | null
  conversionRate: number | null
  products: { productId: string; name: string; format: string | null; unit: string; total: number; buyers: number; avgPerBuyer: number | null }[]
}

/**
 * Les formulaires créés par la structure, en chiffres : pour le formulaire choisi, chaque champ
 * est résumé selon son type (total d'un nombre, part de « Oui », répartition d'une liste,
 * photos prises, relevé produit par produit). Administrateur : toute la structure ; chef : son
 * équipe. Formulaires acceptés seulement.
 */
export function FormStatsPage() {
  const { t } = useTranslation('formStats')
  const period = usePeriod()
  const range = { from: period.from, to: period.to }
  const forms = useQuery({
    queryKey: ['form-stats', range],
    placeholderData: keepPreviousData,
    queryFn: async () => (await api.get<{ forms: FormUsage[] }>('/form-stats', { params: range })).data.forms,
  })
  const [chosen, setChosen] = useState<string | null>(null)
  const selected = forms.data?.find((f) => f.id === chosen) ?? forms.data?.[0]
  const stats = useQuery({
    queryKey: ['form-stats', selected?.id, range],
    enabled: !!selected,
    queryFn: async () => (await api.get<FormStats>(`/form-stats/${selected!.id}`, { params: range })).data,
  })

  return (
    <Page>
      <PageHeader title={t('title')} description={t('desc')} />
      <div className="flex flex-wrap items-end gap-3">
        <PeriodPicker period={period} />
        {!!forms.data?.length && (
          <div className="flex flex-col gap-1.5">
            <Label>{t('filterForm')}</Label>
            <Select value={selected?.id ?? ''} onValueChange={(v) => v && setChosen(v)}>
              <SelectTrigger className="w-72" aria-label={t('filterForm')}>
                <SelectValue>{(v: string) => forms.data?.find((f) => f.id === v)?.name ?? t('formFallback')}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {forms.data.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.name} ({f.submissions})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
      <QueryState query={forms}>
        {!forms.data?.length ? (
          <EmptyState icon={ClipboardList} title={t('empty')} description={t('emptyDesc')} />
        ) : (
          <QueryState query={stats}>
            {stats.data && (
              <div className="flex flex-col gap-3">
                <p className="text-sm text-muted-foreground">
                  {t('submissionsCount', { count: stats.data.submissions })}
                  {stats.data.outlets > 0 && t('outletsCount', { count: stats.data.outlets })}
                </p>
                {stats.data.purchases && <PurchasesCard stats={stats.data.purchases} />}
                <div className="grid gap-3 md:grid-cols-2">
                  {stats.data.fields.map((f) => (
                    <FieldCard key={f.key} label={f.label} stats={f.stats} total={stats.data.submissions} />
                  ))}
                </div>
              </div>
            )}
          </QueryState>
        )}
      </QueryState>
    </Page>
  )
}

function Bar({ value }: { value: number }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-md bg-muted/40 p-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-2xl font-semibold tabular-nums">{value}</span>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </div>
  )
}

/** Les ventes : points de vente qui ont acheté, nouveaux clients, quantité moyenne par point de vente. */
function PurchasesCard({ stats: p }: { stats: PurchaseStats }) {
  const { t } = useTranslation('formStats')
  const units = new Set(p.products.map((x) => x.unit))
  const unit = units.size === 1 ? ` ${[...units][0]}` : ''
  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-card p-4" aria-label={t('sales.title')}>
      <h2 className="font-medium">{t('sales.title')}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          label={t('sales.buyers')}
          value={formatNumber(p.buyers)}
          hint={p.conversionRate === null ? undefined : t('sales.conversion', { rate: formatNumber(p.conversionRate) })}
        />
        <Kpi label={t('sales.newClients')} value={formatNumber(p.newClients)} hint={t('sales.newClientsHint')} />
        <Kpi label={t('sales.avgPerBuyer')} value={p.avgPerBuyer === null ? '—' : `${formatNumber(p.avgPerBuyer)}${unit}`} />
        <Kpi label={t('sales.total')} value={`${formatNumber(p.total)}${unit}`} />
      </div>
      {p.products.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1 pr-3 font-medium">{t('colProduct')}</th>
                <th className="py-1 pr-3 font-medium">{t('sales.colTotal')}</th>
                <th className="py-1 pr-3 font-medium">{t('sales.colBuyers')}</th>
                <th className="py-1 font-medium">{t('sales.colAvg')}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {p.products.map((x) => (
                <tr key={x.productId}>
                  <td className="py-1.5 pr-3">{productName(x)}</td>
                  <td className="py-1.5 pr-3 tabular-nums">{x.total ? `${formatNumber(x.total)} ${x.unit}` : '—'}</td>
                  <td className="py-1.5 pr-3 tabular-nums">{x.buyers}</td>
                  <td className="py-1.5 tabular-nums">{x.avgPerBuyer === null ? '—' : `${formatNumber(x.avgPerBuyer)} ${x.unit}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

/** Un champ du formulaire, résumé selon son type. */
function FieldCard({ label, stats: s, total }: { label: string; stats: FieldStats; total: number }) {
  const { t } = useTranslation('formStats')
  const replies = t('repliesCount', { answered: s.answered, total })
  return (
    <section
      className={`flex flex-col gap-2 rounded-lg border bg-card p-4 ${s.kind === 'products' ? 'md:col-span-2' : ''}`}
      aria-label={label}
    >
      <h2 className="font-medium">{label}</h2>
      {s.kind === 'number' && (
        <>
          <p className="text-2xl font-semibold tabular-nums">{formatNumber(s.sum)}</p>
          <p className="text-xs text-muted-foreground">
            {s.avg === null
              ? replies
              : t('numberStats', {
                  avg: formatNumber(s.avg),
                  min: formatNumber(s.min ?? 0),
                  max: formatNumber(s.max ?? 0),
                  replies,
                })}
          </p>
        </>
      )}
      {s.kind === 'boolean' && (
        <>
          <p className="text-2xl font-semibold tabular-nums">{s.yesRate === null ? '—' : t('yesRate', { rate: s.yesRate })}</p>
          {s.yesRate !== null && <Bar value={s.yesRate} />}
          <p className="text-xs text-muted-foreground">{t('yesNo', { yes: s.yes, no: s.no })}</p>
        </>
      )}
      {s.kind === 'select' && (
        <>
          <ul className="flex flex-col gap-2">
            {s.options.map((o) => {
              const pct = s.answered ? Math.round((o.count * 100) / s.answered) : 0
              return (
                <li key={o.value} className="flex flex-col gap-1 text-sm">
                  <span className="flex justify-between gap-2">
                    <span>{o.value}</span>
                    <span className="tabular-nums">
                      {o.count} · {pct} %
                    </span>
                  </span>
                  <Bar value={pct} />
                </li>
              )
            })}
          </ul>
          <p className="text-xs text-muted-foreground">{replies}</p>
        </>
      )}
      {s.kind === 'photo' && (
        <>
          <p className="text-2xl font-semibold tabular-nums">{t('photoCount', { count: s.answered })}</p>
          <p className="text-xs text-muted-foreground">{t('photoTaken', { count: total })}</p>
        </>
      )}
      {s.kind === 'products' &&
        (s.products.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('noProducts')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="py-1 pr-3 font-medium">{t('colProduct')}</th>
                  <th className="py-1 pr-3 font-medium">{t('colStockouts')}</th>
                  <th className="py-1 pr-3 font-medium">{t('colAvgStock')}</th>
                  <th className="py-1 pr-3 font-medium">{t('colAvgPrice')}</th>
                  <th className="py-1 font-medium">{t('colSold')}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {s.products.map((p) => (
                  <tr key={p.productId}>
                    <td className="py-1.5 pr-3">
                      {productName(p)}
                      {!p.own && <span className="ml-1.5 text-xs text-status-paused">{t('competitor')}</span>}
                    </td>
                    <td className={`py-1.5 pr-3 tabular-nums ${p.stockouts ? 'text-status-alert' : ''}`}>
                      {p.checked ? `${p.stockouts}/${p.checked}` : '—'}
                    </td>
                    <td className="py-1.5 pr-3">{p.avgStock === null ? '—' : formatQuantity(p.avgStock, p)}</td>
                    <td className="py-1.5 pr-3 tabular-nums">{p.avgPrice === null ? '—' : formatMoney(p.avgPrice)}</td>
                    <td className="py-1.5">{p.sold ? formatQuantity(p.sold, p) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      {s.kind === 'text' && <p className="text-sm text-muted-foreground">{t('textNote', { replies })}</p>}
    </section>
  )
}
