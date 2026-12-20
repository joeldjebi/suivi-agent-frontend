import { Feature, Role, type MissionField, type Packaging } from '@suivi/shared'
import { useQuery } from '@tanstack/react-query'
import { QueryState } from '@/components/app/page'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDateTime } from '@/lib/format'
import { formatMoney, useFeature } from '@/lib/subscription'
import type { PhotoMeta } from '@/lib/types'
import { SubmissionPhoto } from '../missions/SubmissionPhoto'
import { PhotoAnalysisPanel } from '../photo-ai/PhotoAnalysisPanel'
import { formatQuantity, productName } from '../products/products'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { fieldValue } from './outlets'

interface Reading {
  productId: string
  name: string
  format: string | null
  own: boolean
  unit: string
  packagings: Packaging[]
  presence: boolean | null
  stock: number | null
  price: number | null
  sold: number | null
}

interface VisitDetail {
  id: string
  formName: string
  agent: string
  submittedAt: string
  distance: number | null
  status: string
  rejectedReason: string | null
  fields: MissionField[]
  data: Record<string, unknown>
  photos: Record<string, PhotoMeta>
  readings: Reading[]
}

/** Détail d'une visite libre : réponses, relevé des produits et photos (agrandissement, position). */
export function VisitDetailDialog({ visitId, onClose }: { visitId: string | null; onClose: () => void }) {
  return (
    <Dialog open={!!visitId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">{visitId && <VisitBody id={visitId} />}</DialogContent>
    </Dialog>
  )
}

function VisitBody({ id }: { id: string }) {
  const { t } = useTranslation('outlets')
  const visit = useQuery({
    queryKey: ['outlet-visit', id],
    queryFn: async () => (await api.get<VisitDetail>(`/outlets/visits/${id}`)).data,
  })
  const v = visit.data
  const answers = v?.fields.filter((f) => f.type !== 'photo' && f.type !== 'products') ?? []
  const photos = v?.fields.filter((f) => f.type === 'photo' && typeof v.data[f.key] === 'string') ?? []
  const { user } = useMe()
  const photoAi = useFeature(Feature.PhotoAi)
  const canRequest = photoAi && user.role !== Role.Agent
  // Photos de rayon (ou déjà analysées) : leur analyse par l'IA, sous les photos.
  const shelves = photos.filter((f) => {
    const meta = v?.photos[v.data[f.key] as string]
    return photoAi && (meta?.kind === 'shelf' || !!meta?.analysis)
  })
  const [analyzing, setAnalyzing] = useState<string | null>(null)

  return (
    <>
      <DialogHeader>
        <DialogTitle>{v ? t('visitDetail.title', { name: v.formName }) : t('visitDetail.titleFallback')}</DialogTitle>
        <DialogDescription>
          {v
            ? [
                formatDateTime(v.submittedAt),
                v.agent,
                v.distance != null ? t('visitDetail.atMetersFull', { distance: v.distance }) : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : ''}
        </DialogDescription>
      </DialogHeader>
      <QueryState query={visit}>
        {v && (
          <div className="flex flex-col gap-4 text-sm">
            {v.status === 'rejected' && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-destructive">
                {v.rejectedReason ? t('visitDetail.rejectedReason', { reason: v.rejectedReason }) : t('visitDetail.rejected')}
              </p>
            )}
            {answers.length > 0 && (
              <section className="flex flex-col gap-1">
                <h3 className="font-medium">{t('visitDetail.answers')}</h3>
                <dl className="divide-y rounded-lg border">
                  {answers.map((f) => (
                    <div key={f.key} className="flex flex-wrap justify-between gap-2 px-3 py-2">
                      <dt className="text-muted-foreground">{f.label}</dt>
                      <dd className="text-right font-medium">{fieldValue(f, v.data[f.key], t) ?? '—'}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            {v.readings.length > 0 && (
              <section className="flex flex-col gap-1">
                <h3 className="font-medium">{t('visitDetail.readings')}</h3>
                <ul className="divide-y rounded-lg border">
                  {v.readings.map((r) => (
                    <li key={r.productId} className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-2">
                      <span>
                        {productName(r)}
                        {!r.own && <span className="ml-1.5 text-xs text-status-paused">{t('visitDetail.competitor')}</span>}
                      </span>
                      <span className={r.presence === false ? 'text-status-alert' : 'text-muted-foreground'}>
                        {r.presence === false
                          ? t('visitDetail.outOfStock')
                          : [
                              r.stock != null ? t('visitDetail.stock', { qty: formatQuantity(r.stock, r) }) : null,
                              r.price != null ? formatMoney(r.price) : null,
                              r.sold ? t('visitDetail.sold', { qty: formatQuantity(r.sold, r) }) : null,
                            ]
                              .filter(Boolean)
                              .join(' · ') || t('visitDetail.present')}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section className="flex flex-col gap-1">
              <h3 className="font-medium">{t('visitDetail.photos')}</h3>
              {photos.length === 0 ? (
                <p className="text-muted-foreground">{t('visitDetail.noPhotos')}</p>
              ) : (
                <div className="flex flex-wrap gap-3">
                  {photos.map((f) => {
                    const photoId = v.data[f.key] as string
                    return (
                      <div key={f.key} className="flex flex-col gap-1">
                        <SubmissionPhoto id={photoId} meta={v.photos[photoId]} label={f.label} agentName={v.agent} zoneIds={[]} />
                        <span className="max-w-32 text-xs text-muted-foreground">{f.label}</span>
                        {v.photos[photoId]?.shelfScore != null && (
                          <span className="text-xs font-medium">{t('visitDetail.shelfScore', { score: v.photos[photoId].shelfScore })}</span>
                        )}
                        {canRequest && !shelves.includes(f) && analyzing !== photoId && (
                          <button
                            type="button"
                            className="w-fit text-xs text-primary underline-offset-2 hover:underline"
                            onClick={() => setAnalyzing(photoId)}
                          >
                            {t('visitDetail.analyze')}
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
            {(shelves.length > 0 || analyzing) && (
              <section className="flex flex-col gap-2">
                <h3 className="font-medium">{t('visitDetail.shelfAnalysis')}</h3>
                {shelves.map((f) => (
                  <div key={f.key} className="flex flex-col gap-1">
                    {shelves.length > 1 && <span className="text-xs text-muted-foreground">{f.label}</span>}
                    <PhotoAnalysisPanel photoId={v.data[f.key] as string} canRequest={canRequest} />
                  </div>
                ))}
                {analyzing && !shelves.some((f) => v.data[f.key] === analyzing) && (
                  <PhotoAnalysisPanel photoId={analyzing} canRequest={canRequest} />
                )}
              </section>
            )}
          </div>
        )}
      </QueryState>
    </>
  )
}
