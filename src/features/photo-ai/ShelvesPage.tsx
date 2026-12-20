import { Feature, Role } from '@suivi/shared'
import { Bot, Camera, PieChart, Store } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { EmptyState, Page, PageHeader, QueryState } from '@/components/app/page'
import { PeriodPicker } from '@/components/app/period-picker'
import { StatusPill } from '@/components/app/status'
import { Progress } from '@/components/ui/progress'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useMe } from '@/lib/auth'
import { formatDate, formatDateTime } from '@/lib/format'
import { usePeriod } from '@/lib/period'
import { formatMoney } from '@/lib/subscription'
import { Card, Chart, Kpi } from '../stats/components'
import { VisitDetailDialog } from '../outlets/VisitDetailDialog'
import { scoreTone, usePhotoAiUsage, useShelfStats } from './photo-ai'

/**
 * Rayons : ce que l'IA a lu sur les photos de rayon de la période. Score moyen, part de rayon
 * de nos produits, présence et prix par produit, dernier état de chaque point de vente.
 */
export function ShelvesPage() {
  const { t } = useTranslation('photoAi')
  const period = usePeriod()
  const stats = useShelfStats(period.from, period.to)
  const usage = usePhotoAiUsage()
  const { user } = useMe()
  const [visit, setVisit] = useState<string | null>(null)
  const s = stats.data
  const u = usage.data
  const weeks = (s?.weeks ?? []).map((w) => ({
    ...w,
    label: t('shelves.weekLabel', { date: formatDate(w.week).slice(0, 5) }),
    share: w.share ?? 0,
  }))

  return (
    <Page>
      <PageHeader title={t('page.title')} description={t('page.desc')} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PeriodPicker period={period} />
        {u && (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            <span className="font-medium text-foreground">
              {u.used} / {u.quota + u.bonus}
            </span>{' '}
            {t('usage.photosIn', { month: t(`months.${Number(u.month.slice(5)) - 1}`) })}
            {u.bonus > 0 && ` ${t('usage.bonus', { count: u.bonus })}`}
            {!u.auto && ` · ${t('usage.autoOff')}`}
            {!u.configured && ` · ${t('usage.unavailable')}`}
            {user.role === Role.Admin && (
              <>
                {' · '}
                <Link to="/settings#photo-ai" className="text-primary underline-offset-2 hover:underline">
                  {t('usage.settings')}
                </Link>
              </>
            )}
          </p>
        )}
      </div>
      <QueryState query={stats}>
        {s && s.analyses === 0 ? (
          <EmptyState icon={Camera} title={t('empty.title')} description={t('empty.desc')} />
        ) : (
          s && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Kpi icon={Camera} label={t('kpi.analyzed')} value={String(s.analyses)} />
                <Kpi
                  icon={Bot}
                  label={t('kpi.avgScore')}
                  value={s.avgScore == null ? '—' : String(s.avgScore)}
                  suffix={t('kpi.scoreSuffix')}
                />
                <Kpi
                  icon={PieChart}
                  label={t('kpi.share')}
                  value={s.share == null ? '—' : `${s.share} %`}
                  hint={t('kpi.shareHint')}
                />
                <Kpi icon={Store} label={t('kpi.outlets')} value={String(s.outletCount)} />
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <Card title={t('card.weekScore')}>
                  <Chart data={weeks} dataKey="avgScore" name={t('chart.avgScore')} height={220} />
                </Card>
                <Card title={t('card.weekShare')}>
                  <Chart data={weeks} dataKey="share" name={t('chart.share')} height={220} />
                </Card>
              </div>
              <Card title={t('card.productsVsComp')} flush>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('col.product')}</TableHead>
                      <TableHead className="min-w-40">{t('col.presence')}</TableHead>
                      <TableHead className="text-right">{t('col.avgFacings')}</TableHead>
                      <TableHead className="text-right">{t('col.avgPrice')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {s.products.map((p) => (
                      <TableRow key={p.productId}>
                        <TableCell>
                          {p.name}
                          {p.format && <span className="text-muted-foreground"> · {p.format}</span>}
                          {!p.own && <span className="ml-1.5 text-xs text-status-paused">{t('row.competitor')}</span>}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Progress value={p.presence} className="h-2 w-24" aria-label={t('row.presenceAria', { percent: p.presence })} />
                            <span className="text-sm tabular-nums">{p.presence} %</span>
                            <span className="text-xs text-muted-foreground">{t('row.outOf', { count: p.analyses })}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{p.avgFacings ?? '—'}</TableCell>
                        <TableCell className="text-right tabular-nums">{p.avgPrice != null ? formatMoney(p.avgPrice) : '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
              <Card title={t('card.lastShelf')} flush>
                {s.outlets.length === 0 ? (
                  <p className="p-4 text-sm text-muted-foreground">{t('shelves.noOutlets')}</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t('col.outlet')}</TableHead>
                        <TableHead>{t('col.score')}</TableHead>
                        <TableHead className="text-right">{t('col.sharePct')}</TableHead>
                        <TableHead>{t('col.missing')}</TableHead>
                        <TableHead>{t('col.photo')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {s.outlets.map((o) => (
                        <TableRow key={o.outletId}>
                          <TableCell className="font-medium">{o.outletName}</TableCell>
                          <TableCell>
                            <StatusPill tone={scoreTone(o.score)} icon={Bot} label={`${o.score} / 100`} />
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{o.share != null ? `${o.share} %` : '—'}</TableCell>
                          <TableCell className={o.missing.length ? 'text-status-alert' : 'text-muted-foreground'}>
                            {o.missing.length ? o.missing.join(', ') : t('shelves.none')}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {o.submissionId ? (
                              <button
                                type="button"
                                className="text-left text-primary underline-offset-2 hover:underline"
                                onClick={() => setVisit(o.submissionId)}
                              >
                                {formatDateTime(o.analyzedAt)}
                              </button>
                            ) : (
                              formatDateTime(o.analyzedAt)
                            )}
                            <span className="block text-xs">{o.agent}</span>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </>
          )
        )}
      </QueryState>
      <VisitDetailDialog visitId={visit} onClose={() => setVisit(null)} />
    </Page>
  )
}

export const SHELVES_FEATURE = Feature.PhotoAi
