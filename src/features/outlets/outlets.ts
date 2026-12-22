import { type MissionField, OUTLET_STATUS_LABELS, OutletStatus } from '@suivi/shared'
import { useQuery } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import { CheckCircle2, CircleSlash, PauseCircle, Sparkles, Target, type LucideIcon } from 'lucide-react'
import { api } from '@/lib/api'

/** `t` lié à n'importe quel namespace : les clés sont préfixées « outlets: ». */
type T = TFunction<string>

/** Libellé traduit d'un statut (les libellés français de @suivi/shared servent de secours). */
export const outletStatusLabel = (status: OutletStatus, t: T): string => t(`outlets:status.${status}`)

export interface Outlet {
  id: string
  name: string
  category: string | null
  managerName: string | null
  phone: string | null
  landmark: string | null
  city: string | null
  /** Quartier */
  district: string | null
  lat: number | null
  lng: number | null
  accuracy: number | null
  /**
   * Position approximative (quartier ou ville) d'un point de vente importé sans coordonnées :
   * carte seulement, il reste « à localiser ». null dès que la vraie position est connue.
   */
  approx: { lat: number; lng: number; source: 'district' | 'city' } | null
  /** Commercial du fichier d'import encore sans compte */
  pendingAgent: { name: string | null; phone: string | null } | null
  status: OutletStatus
  statusChangedAt: string
  photoId: string | null
  data: Record<string, unknown>
  zone: { id: string; name: string } | null
  createdBy: { id: string; name: string } | null
  /** Agent responsable ; null : visible des agents de la zone */
  agent: { id: string; name: string } | null
  createdAt: string
  updatedAt: string
  distance?: number
  /** Fréquence propre (jours) ; null : celle de la structure */
  visitFrequencyDays: number | null
  /** Type de client (prise de commande) ; null : celui par défaut */
  priceList: { id: string; name: string } | null
  /** Fréquence appliquée (jours) ; 0 : pas de suivi */
  frequencyDays: number
  lastVisitAt: string | null
  /** Visite attendue au plus tard */
  dueAt: string | null
  overdue: boolean
  daysSinceVisit: number | null
}

export interface OutletHistory {
  id: string
  fromStatus: OutletStatus | null
  toStatus: OutletStatus
  comment: string | null
  createdAt: string
  user: { id: string; name: string } | null
}

export interface OutletVisit {
  id: string
  /** null : visite libre (sans mission) */
  missionId: string | null
  missionTitle: string
  /** Formulaire rempli */
  formName: string
  agent: string
  submittedAt: string
  /** Distance mesurée entre l'agent et le point de vente, en mètres */
  distance: number | null
  status: 'accepted' | 'rejected'
}

/** Changement d'agent responsable (transfert), du plus récent au plus ancien. */
export interface OutletAgentChange {
  id: string
  from: { id: string; name: string } | null
  to: { id: string; name: string } | null
  by: { id: string; name: string } | null
  reason: string | null
  createdAt: string
}

export interface OutletDetail extends Outlet {
  history: OutletHistory[]
  visits: OutletVisit[]
  agentChanges: OutletAgentChange[]
}

export interface OutletPage {
  items: Outlet[]
  total: number
  page: number
  limit: number
  counts: Record<OutletStatus, number>
  /** En retard de visite */
  overdue: number
}

export interface OutletPoint {
  id: string
  name: string
  status: OutletStatus
  category: string | null
  lat: number
  lng: number
  overdue: boolean
  /** Point « à localiser » placé à sa position approximative (carte avec withApprox) */
  approx?: 'district' | 'city' | null
}

export interface OutletForm {
  fields: MissionField[]
  categories: string[]
  statuses: { value: OutletStatus; label: string }[]
}

type Tone = 'active' | 'paused' | 'alert' | 'ended' | 'info'

/** Libellé, pastille et couleur sur la carte de chaque statut. */
export const OUTLET_STATUS: Record<OutletStatus, { label: string; tone: Tone; icon: LucideIcon; color: string }> = {
  new: { label: OUTLET_STATUS_LABELS.new, tone: 'info', icon: Sparkles, color: '#2563eb' },
  prospect: { label: OUTLET_STATUS_LABELS.prospect, tone: 'paused', icon: Target, color: '#d97706' },
  active: { label: OUTLET_STATUS_LABELS.active, tone: 'active', icon: CheckCircle2, color: '#16a34a' },
  inactive: { label: OUTLET_STATUS_LABELS.inactive, tone: 'ended', icon: PauseCircle, color: '#64748b' },
  closed: { label: OUTLET_STATUS_LABELS.closed, tone: 'alert', icon: CircleSlash, color: '#dc2626' },
}

export const STATUSES = Object.values(OutletStatus)

export function useOutletForm() {
  return useQuery({
    queryKey: ['outlets', 'form'],
    queryFn: async () => (await api.get<OutletForm>('/outlets/form')).data,
    staleTime: 60_000,
  })
}

export function useOutlet(id: string | null) {
  return useQuery({
    queryKey: ['outlets', 'detail', id],
    enabled: !!id,
    queryFn: async () => (await api.get<OutletDetail>(`/outlets/${id}`)).data,
  })
}

/** Réponse d'un champ de la fiche, lisible. */
export function fieldValue(field: MissionField, value: unknown, t: T): string | null {
  if (value === undefined || value === null || value === '') return null
  if (field.type === 'boolean') return value ? t('outlets:field.yes') : t('outlets:field.no')
  if (field.type === 'date' && typeof value === 'string') {
    const [y, m, d] = value.split('-')
    return `${d}/${m}/${y}`
  }
  if (field.type === 'number' && typeof value === 'number') return value.toLocaleString('fr-FR')
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(String).join(', ')
  return typeof value === 'object' ? null : String(value)
}

/** « Visité il y a 12 j », « Visité aujourd'hui », « Jamais visité ». */
export function visitLabel(o: Pick<Outlet, 'daysSinceVisit' | 'lastVisitAt'>, t: T): string {
  if (!o.lastVisitAt || o.daysSinceVisit === null) return t('outlets:visit.never')
  if (o.daysSinceVisit === 0) return t('outlets:visit.today')
  return t('outlets:visit.daysAgo', { days: o.daysSinceVisit })
}

/** Commercial d'un fichier d'import encore sans compte (GET /outlets/import/agents). */
export interface PendingAgent {
  /** null : le fichier ne donnait que son nom */
  phone: string | null
  name: string | null
  outlets: number
  firstName: string
  lastName: string
  /** Un compte agent porte déjà ce numéro : il suffit de rattacher */
  existingAgentId: string | null
}

export function usePendingAgents(enabled = true) {
  return useQuery({
    queryKey: ['outlets', 'pending-agents'],
    enabled,
    queryFn: async () => (await api.get<PendingAgent[]>('/outlets/import/agents')).data,
  })
}
