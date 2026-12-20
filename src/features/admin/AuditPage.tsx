import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import { FileClock } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyState, Page, PageHeader, QueryState } from '@/components/app/page'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDateTime, fullName } from '@/lib/format'
import { useAllUsers } from '@/lib/queries'
import type { AuditLog, Page as PageOf } from '@/lib/types'

/** Actions nommées (clé i18n sans point). */
const ACTIONS: Record<string, string> = {
  'auth.register': 'register',
  'auth.login': 'login',
  'auth.login_failed': 'loginFailed',
}

/** Verbe d'une action, d'après son nom (create, update, remove…). */
function verbKey(method: string) {
  const m = method.toLowerCase()
  if (/^(create|add|register|send|upload|import|start|submit)/.test(m)) return 'add'
  if (/^(remove|delete|archive|deactivate|cancel)/.test(m)) return 'remove'
  if (/^(approve|accept|decide|validate)/.test(m)) return 'decision'
  if (/^(reject|refuse)/.test(m)) return 'refusal'
  return 'modification'
}

/** « ZonesController.create » → « Zones · Ajout » */
function describe(action: string, t: TFunction<string>) {
  if (ACTIONS[action]) return t(`audit:action.${ACTIONS[action]}`)
  const [controller = '', method = ''] = action.split('.')
  const subject = t(`audit:subject.${controller.replace(/Controller$/, '')}`, { defaultValue: t('audit:subjectFallback') })
  return t('audit:entry', { subject, verb: t(`audit:verb.${verbKey(method)}`) })
}

/** Réussi ou refusé, sans code technique. */
function outcome(log: AuditLog, t: TFunction<string>) {
  if (log.action === 'auth.login_failed') return { label: t('audit:outcome.denied'), failed: true }
  const failed = !!log.statusCode && log.statusCode >= 400
  return { label: failed ? t('audit:outcome.denied') : t('audit:outcome.granted'), failed }
}

export function AuditPage() {
  const { t } = useTranslation('audit')
  const { settings } = useMe()
  const users = useAllUsers()
  const [page, setPage] = useState(1)
  const query = useQuery({
    queryKey: ['audit', page],
    queryFn: async () => (await api.get<PageOf<AuditLog>>('/audit-logs', { params: { page, limit: 50 } })).data,
    placeholderData: keepPreviousData,
  })
  const items = query.data?.items ?? []
  const pages = query.data ? Math.max(1, Math.ceil(query.data.total / query.data.limit)) : 1

  return (
    <Page>
      <PageHeader title={t('title')} description={t('desc')} />
      <QueryState query={query}>
        {items.length === 0 ? (
          <EmptyState icon={FileClock} title={t('empty')} />
        ) : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('col.date')}</TableHead>
                  <TableHead>{t('col.user')}</TableHead>
                  <TableHead>{t('col.action')}</TableHead>
                  <TableHead>{t('col.result')}</TableHead>
                  <TableHead>{t('col.ip')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="tabular-nums">{formatDateTime(log.createdAt, settings.timezone)}</TableCell>
                    <TableCell>{log.userId ? fullName(users.data?.find((u) => u.id === log.userId)) : '—'}</TableCell>
                    <TableCell>{describe(log.action, t)}</TableCell>
                    <TableCell className={outcome(log, t).failed ? 'text-destructive' : undefined}>{outcome(log, t).label}</TableCell>
                    <TableCell className="font-mono text-xs">{log.ip ?? '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-end gap-2 text-sm">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              {t('prev')}
            </Button>
            <span className="tabular-nums text-muted-foreground">{t('pageOf', { page, pages })}</span>
            <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              {t('next')}
            </Button>
          </div>
        )}
      </QueryState>
    </Page>
  )
}
