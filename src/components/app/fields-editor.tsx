import { Feature, FieldType, type MissionField, type ProductFieldConfig, ProductMeasure, ProductScope } from '@suivi/shared'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { productName, useProducts } from '@/features/products/products'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useFeature } from '@/lib/subscription'

export interface DraftField extends MissionField {
  /** Texte saisi pour les options d'une liste (une par ligne). */
  optionsText: string
  /** Options en anglais (une par ligne), pour la double saisie FR/EN. */
  optionsEnText: string
}

/** Découpe un texte « une option par ligne » en liste nettoyée. */
const splitLines = (text: string): string[] =>
  text
    .split('\n')
    .map((o) => o.trim())
    .filter(Boolean)

/** « Montant collecté (FCFA) » → « montant_collecte_fcfa » */
function slugify(label: string): string {
  const slug = label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50)
  return /^[a-z]/.test(slug) ? slug : `champ_${slug}`.slice(0, 50)
}

export const toDrafts = (fields: MissionField[] = []): DraftField[] =>
  fields.map((f) => ({
    ...f,
    optionsText: (f.options ?? []).join('\n'),
    optionsEnText: (f.options_en ?? []).join('\n'),
  }))

export const fromDrafts = (drafts: DraftField[]): MissionField[] =>
  drafts.map(({ optionsText, optionsEnText, ...f }) => {
    const isSelect = f.type === FieldType.Select
    const optionsEn = isSelect ? splitLines(optionsEnText) : []
    return {
      ...f,
      label: f.label.trim(),
      label_en: f.label_en?.trim() || undefined,
      shelf: f.type === FieldType.Photo && f.shelf ? true : undefined,
      options: isSelect ? splitLines(optionsText) : undefined,
      options_en: isSelect && optionsEn.length ? optionsEn : undefined,
    }
  })

/** Ce qui empêche d'enregistrer les champs, ou null. */
export function fieldsError(drafts: DraftField[], t: TFunction<string>): string | null {
  const products = drafts.find(
    (f) =>
      f.type === FieldType.Products &&
      (!f.products?.measures.length || (f.products.scope === ProductScope.Selected && !f.products.productIds?.length)),
  )
  if (products) return t('shared:fe.errProductsMeasures', { name: products.label || t('shared:fe.errProductsDefault') })
  const keys = drafts.map((f) => f.key)
  if (drafts.some((f) => !f.label.trim())) return t('shared:fe.errFieldLabel')
  if (new Set(keys).size !== keys.length) return t('shared:fe.errDuplicateKey')
  if (drafts.some((f) => f.type === FieldType.Select && !f.optionsText.trim())) return t('shared:fe.errSelectOptions')
  return null
}

/**
 * Éditeur de champs personnalisés (formulaires de mission, fiche des points de vente) :
 * libellé, type, options, obligatoire, ordre.
 */
export function FieldsEditor({
  fields,
  onChange,
  savedKeys = [],
  title,
  emptyText,
  allowProducts = false,
}: {
  fields: DraftField[]
  onChange: (fields: DraftField[]) => void
  /** Identifiants déjà enregistrés : ils ne changent plus (les réponses y sont rattachées). */
  savedKeys?: string[]
  title?: string
  emptyText: string
  /** Relevé par produit (formulaires de mission, formule qui l'inclut) */
  allowProducts?: boolean
}) {
  const { t } = useTranslation('shared')
  const photoAi = useFeature(Feature.PhotoAi)
  const update = (index: number, patch: Partial<DraftField>) => onChange(fields.map((f, i) => (i === index ? { ...f, ...patch } : f)))
  const move = (index: number, delta: number) => {
    const next = [...fields]
    const [item] = next.splice(index, 1)
    next.splice(index + delta, 0, item)
    onChange(next)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">{title ?? t('fe.title')}</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            onChange([...fields, { key: '', label: '', type: FieldType.Text, required: false, optionsText: '', optionsEnText: '' }])
          }
        >
          <Plus aria-hidden /> {t('fe.addField')}
        </Button>
      </div>
      {fields.length === 0 && <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">{emptyText}</p>}
      {fields.map((f, i) => (
        <div key={i} className="flex flex-col gap-3 rounded-lg border p-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
            <Field>
              <FieldLabel htmlFor={`f-${i}-label`}>{t('fe.label')}</FieldLabel>
              <Input
                id={`f-${i}-label`}
                value={f.label}
                placeholder={t('fe.labelPlaceholder')}
                onChange={(e) =>
                  update(i, {
                    label: e.target.value,
                    ...(f.key && savedKeys.includes(f.key) ? {} : { key: slugify(e.target.value) }),
                  })
                }
              />
              {f.key && <FieldDescription>{t('fe.identifier', { key: f.key })}</FieldDescription>}
            </Field>
            <Field>
              <FieldLabel>{t('fe.type')}</FieldLabel>
              <Select
                value={f.type}
                onValueChange={(v) =>
                  v &&
                  update(i, {
                    type: v as FieldType,
                    ...(v === FieldType.Products && !f.products ? { products: DEFAULT_PRODUCTS } : {}),
                  })
                }
              >
                <SelectTrigger className="w-full" aria-label={t('fe.typeAria', { n: i + 1 })}>
                  <SelectValue>{(v: FieldType) => t(`common:fieldType.${v}`)}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {Object.values(FieldType)
                    .filter((ft) => ft !== FieldType.Products || allowProducts)
                    .map((ft) => (
                      <SelectItem key={ft} value={ft}>
                        {t(`common:fieldType.${ft}`)}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor={`f-${i}-label-en`}>{t('fe.labelEn')}</FieldLabel>
            <Input
              id={`f-${i}-label-en`}
              value={f.label_en ?? ''}
              placeholder={t('fe.labelEnPlaceholder')}
              onChange={(e) => update(i, { label_en: e.target.value })}
            />
          </Field>
          {f.type === FieldType.Products && f.products && (
            <ProductFieldEditor config={f.products} onChange={(products) => update(i, { products })} />
          )}
          {f.type === FieldType.Photo && allowProducts && photoAi && (
            <label className="flex items-start gap-2 rounded-md border p-3 text-sm">
              <Checkbox className="mt-0.5" checked={!!f.shelf} onCheckedChange={(c) => update(i, { shelf: c === true })} />
              <span>
                {t('fe.shelfPhoto')}
                <span className="block text-xs text-muted-foreground">{t('fe.shelfPhotoDesc')}</span>
              </span>
            </label>
          )}
          {f.type === FieldType.Select && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor={`f-${i}-options`}>{t('fe.options')}</FieldLabel>
                <Textarea id={`f-${i}-options`} rows={3} value={f.optionsText} onChange={(e) => update(i, { optionsText: e.target.value })} />
              </Field>
              <Field>
                <FieldLabel htmlFor={`f-${i}-options-en`}>{t('fe.optionsEn')}</FieldLabel>
                <Textarea
                  id={`f-${i}-options-en`}
                  rows={3}
                  value={f.optionsEnText}
                  placeholder={t('fe.optionsEnPlaceholder')}
                  onChange={(e) => update(i, { optionsEnText: e.target.value })}
                />
              </Field>
            </div>
          )}
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={f.required} onCheckedChange={(c) => update(i, { required: c })} />
              {t('fe.required')}
            </label>
            <div className="flex">
              <Button variant="ghost" size="icon-sm" aria-label={t('fe.moveUp')} disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp aria-hidden />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t('fe.moveDown')}
                disabled={i === fields.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown aria-hidden />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t('fe.removeField')}
                onClick={() => onChange(fields.filter((_, j) => j !== i))}
              >
                <Trash2 aria-hidden />
              </Button>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

const ALL_CATEGORIES = '__all__'

const DEFAULT_PRODUCTS: ProductFieldConfig = {
  scope: ProductScope.All,
  measures: [ProductMeasure.Presence, ProductMeasure.Stock, ProductMeasure.Price],
}

const SCOPES: [ProductScope, string][] = [
  [ProductScope.All, 'scopeAll'],
  [ProductScope.Own, 'scopeOwn'],
  [ProductScope.Competitor, 'scopeCompetitor'],
  [ProductScope.Selected, 'scopeSelected'],
]

/** Relevé par produit : les produits concernés et ce que l'agent relève pour chacun. */
function ProductFieldEditor({ config, onChange }: { config: ProductFieldConfig; onChange: (config: ProductFieldConfig) => void }) {
  const { t } = useTranslation('shared')
  const products = useProducts()
  const all = products.data ?? []
  const categories = [...new Set(all.map((p) => p.category).filter((c): c is string => !!c))]
  const set = (patch: Partial<ProductFieldConfig>) => onChange({ ...config, ...patch })
  const selected = new Set(config.productIds ?? [])
  const concerned = all.filter(
    (p) =>
      (config.scope === ProductScope.All ||
        (config.scope === ProductScope.Own && p.own) ||
        (config.scope === ProductScope.Competitor && !p.own) ||
        (config.scope === ProductScope.Selected && selected.has(p.id))) &&
      (!config.category || p.category === config.category),
  )

  return (
    <div className="flex flex-col gap-3 rounded-md bg-muted/40 p-3">
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-medium">{t('fe.recorded')}</p>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('fe.recorded')}>
          {SCOPES.map(([value, key]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={config.scope === value}
              onClick={() => set({ scope: value })}
              className={cn(
                'h-8 rounded-full border bg-background px-3 text-xs font-medium hover:bg-muted',
                config.scope === value && 'border-primary bg-primary/10 text-primary',
              )}
            >
              {t(`fe.${key}`)}
            </button>
          ))}
        </div>
        {categories.length > 0 && config.scope !== ProductScope.Selected && (
          <Select value={config.category ?? ALL_CATEGORIES} onValueChange={(v) => set({ category: v && v !== ALL_CATEGORIES ? v : null })}>
            <SelectTrigger size="sm" className="w-60" aria-label={t('fe.categoryAria')}>
              <SelectValue>
                {(v: string) => (v !== ALL_CATEGORIES ? t('fe.categoryValue', { category: v }) : t('fe.allCategories'))}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_CATEGORIES}>{t('fe.allCategories')}</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {config.scope === ProductScope.Selected ? (
          <ul className="flex max-h-48 flex-col divide-y overflow-y-auto rounded-md border bg-background">
            {all.map((p) => (
              <li key={p.id}>
                <label className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm hover:bg-muted">
                  <Checkbox
                    checked={selected.has(p.id)}
                    onCheckedChange={(c) =>
                      set({
                        productIds: c ? [...selected, p.id] : [...selected].filter((id) => id !== p.id),
                      })
                    }
                  />
                  <span className="flex-1">{productName(p)}</span>
                  {!p.own && <span className="text-xs text-muted-foreground">{t('fe.competitor')}</span>}
                </label>
              </li>
            ))}
            {all.length === 0 && <li className="p-3 text-center text-sm text-muted-foreground">{t('fe.catalogEmpty')}</li>}
          </ul>
        ) : (
          <FieldDescription>
            {concerned.length
              ? t('fe.concerned', {
                  count: concerned.length,
                  list: concerned.slice(0, 4).map(productName).join(', '),
                  more: concerned.length > 4 ? '…' : '',
                })
              : t('fe.noneMatch')}
          </FieldDescription>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-medium">{t('fe.eachProduct')}</p>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {Object.values(ProductMeasure).map((m) => (
            <label key={m} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={config.measures.includes(m)}
                onCheckedChange={(c) => set({ measures: c ? [...config.measures, m] : config.measures.filter((x) => x !== m) })}
              />
              {t(`common:productMeasure.${m}`)}
            </label>
          ))}
        </div>
      </div>
    </div>
  )
}
