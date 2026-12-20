import { CalendarClock, Clock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate } from '@/lib/format'
import { useApiMutation } from '@/lib/queries'
import { cn } from '@/lib/utils'
import { OVERDUE_COLOR } from './outlet-icons'
import { visitLabel, type Outlet } from './outlets'

const DEFAULT = 'default'
const CHOICES = [7, 14, 30, 60, 90]

/**
 * Suivi des visites d'un point de vente : dernière visite, prochaine visite due (et retard),
 * fréquence propre ou celle de la structure.
 */
export function VisitFrequency({ outlet }: { outlet: Outlet }) {
  const { t } = useTranslation('outlets')
  const { settings } = useMe()
  const save = useApiMutation((days: number | null) => api.patch(`/outlets/${outlet.id}`, { visitFrequencyDays: days }), {
    success: t('toast.frequencySaved'),
    invalidate: [['outlets']],
  })
  const lateDays =
    outlet.overdue && outlet.dueAt ? Math.max(1, Math.round((Date.now() - new Date(outlet.dueAt).getTime()) / 86_400_000)) : 0
  const choices = [...new Set([...CHOICES, ...(outlet.visitFrequencyDays ? [outlet.visitFrequencyDays] : [])])].sort((a, b) => a - b)

  return (
    <section
      className={cn('flex flex-col gap-2 rounded-lg border p-3 text-sm', outlet.overdue && 'border-[#ea580c]/40 bg-[#ea580c]/5')}
      aria-label={t('freq.sectionAria')}
    >
      <div className="flex items-start gap-2">
        {outlet.overdue ? (
          <Clock className="mt-0.5 size-4 shrink-0" style={{ color: OVERDUE_COLOR }} aria-hidden />
        ) : (
          <CalendarClock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        )}
        <div className="flex flex-col">
          <span className="font-medium">{visitLabel(outlet, t)}</span>
          {outlet.frequencyDays === 0 ? (
            <span className="text-xs text-muted-foreground">{t('freq.notTracked')}</span>
          ) : outlet.overdue ? (
            <span className="text-xs font-medium" style={{ color: OVERDUE_COLOR }}>
              {t('freq.overdue', { count: lateDays, date: formatDate(outlet.dueAt) })}
            </span>
          ) : (
            outlet.dueAt && <span className="text-xs text-muted-foreground">{t('freq.nextBefore', { date: formatDate(outlet.dueAt) })}</span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">{t('freq.visit')}</span>
        <Select
          value={outlet.visitFrequencyDays === null ? DEFAULT : String(outlet.visitFrequencyDays)}
          onValueChange={(v) => v && save.mutate(v === DEFAULT ? null : Number(v))}
        >
          <SelectTrigger size="sm" className="w-48" aria-label={t('freq.frequencyAria')}>
            <SelectValue>
              {(v: string) =>
                v === DEFAULT
                  ? settings.outletVisitFrequencyDays
                    ? t('freq.defaultDays', { days: settings.outletVisitFrequencyDays })
                    : t('freq.defaultUntracked')
                  : t('freq.everyDays', { days: v })
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={DEFAULT}>
              {settings.outletVisitFrequencyDays
                ? t('freq.likeOrgDays', { days: settings.outletVisitFrequencyDays })
                : t('freq.likeOrgUntracked')}
            </SelectItem>
            {choices.map((d) => (
              <SelectItem key={d} value={String(d)}>
                {t('freq.everyDays', { days: d })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </section>
  )
}
