import { Feature, PACKAGING_NAMES, PRODUCT_UNITS, Role } from '@suivi/shared'
import { CircleSlash, FileUp, Loader2, MoreHorizontal, Package, PenLine, Plus, RotateCcw, Swords, Trash2, X } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ImportDialog } from '@/components/app/import-dialog'
import { EmptyState, Page, PageHeader, QueryState } from '@/components/app/page'
import { SearchInput } from '@/components/app/search-input'
import { StatusPill } from '@/components/app/status'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { useApiMutation } from '@/lib/queries'
import { useFeature } from '@/lib/subscription'
import { cn } from '@/lib/utils'
import { ReferencePhoto } from '../photo-ai/ReferencePhoto'
import { ProductSuggestions } from './ProductSuggestions'
import { productName, useProducts, type Product } from './products'

type Side = 'all' | 'own' | 'competitor'

/**
 * Catalogue de produits : ceux de la structure et ceux de la concurrence, avec leur unité de
 * base et leurs conditionnements (casier, carton…). Les agents les relèvent pendant les visites.
 */
export function ProductsPage() {
  const { t } = useTranslation('products')
  const { user } = useMe()
  const isAdmin = user.role === Role.Admin
  const [side, setSide] = useState<Side>('all')
  const [q, setQ] = useState('')
  const [showInactive, setShowInactive] = useState(false)
  const [editing, setEditing] = useState<Product | null | undefined>(undefined)
  const [importing, setImporting] = useState(false)
  const [removing, setRemoving] = useState<Product | null>(null)
  const query = useProducts(showInactive)
  const all = query.data ?? []
  const needle = q.trim().toLowerCase()
  const shown = all.filter(
    (p) =>
      (side === 'all' || (side === 'own') === p.own) &&
      (!needle || [p.name, p.brand, p.category, p.format].some((s) => s?.toLowerCase().includes(needle))),
  )
  const counts = { own: all.filter((p) => p.own).length, competitor: all.filter((p) => !p.own).length }
  const toggle = useApiMutation((p: Product) => api.patch(`/products/${p.id}`, { isActive: !p.isActive }), {
    success: t('toast.updated'),
    invalidate: [['products']],
  })

  return (
    <Page>
      <PageHeader
        title={t('page.title')}
        description={t('page.desc')}
        actions={
          isAdmin && (
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setImporting(true)}>
                <FileUp aria-hidden /> {t('g.import')}
              </Button>
              <Button onClick={() => setEditing(null)}>
                <Plus aria-hidden /> {t('g.newProduct')}
              </Button>
            </div>
          )
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={side} onValueChange={(v) => setSide(v as Side)}>
          <TabsList>
            <TabsTrigger value="all">
              {t('side.all')} ({all.length})
            </TabsTrigger>
            <TabsTrigger value="own">
              {t('side.own')} ({counts.own})
            </TabsTrigger>
            <TabsTrigger value="competitor">
              {t('side.competitor')} ({counts.competitor})
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <SearchInput value={q} onChange={setQ} placeholder={t('search.placeholder')} label={t('search.label')} className="w-64" />
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <Switch size="sm" checked={showInactive} onCheckedChange={setShowInactive} />
          {t('g.showInactive')}
        </label>
      </div>
      <ProductSuggestions />
      <QueryState query={query}>
        {all.length === 0 ? (
          <EmptyState
            icon={Package}
            title={t('empty.title')}
            description={isAdmin ? t('empty.descAdmin') : t('empty.descAgent')}
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('col.product')}</TableHead>
                  <TableHead>{t('col.category')}</TableHead>
                  <TableHead>{t('col.unitPacks')}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t('col.actions')}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((p) => (
                  <TableRow key={p.id} className={cn(!p.isActive && 'text-muted-foreground')}>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <span className="flex flex-wrap items-center gap-2 font-medium">
                          {productName(p)}
                          {!p.own && <StatusPill tone="paused" icon={Swords} label={t('badge.competitor')} className="h-5" />}
                          {!p.isActive && <StatusPill tone="ended" icon={CircleSlash} label={t('badge.inactive')} className="h-5" />}
                        </span>
                        {p.brand && <span className="text-xs text-muted-foreground">{p.brand}</span>}
                      </div>
                    </TableCell>
                    <TableCell>{p.category ?? '—'}</TableCell>
                    <TableCell>
                      <span className="flex flex-wrap gap-1.5 text-sm">
                        <span className="rounded-md bg-muted px-2 py-0.5">{p.unit}</span>
                        {p.packagings.map((pack) => (
                          <span key={pack.name} className="rounded-md border px-2 py-0.5">
                            {pack.name} = {pack.units}
                          </span>
                        ))}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      {isAdmin && (
                        <DropdownMenu>
                          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t('actionsFor', { name: p.name })} />}>
                            <MoreHorizontal aria-hidden />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setEditing(p)}>
                              <PenLine aria-hidden /> {t('g.edit')}
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={toggle.isPending} onClick={() => toggle.mutate(p)}>
                              {p.isActive ? <CircleSlash aria-hidden /> : <RotateCcw aria-hidden />}
                              {p.isActive ? t('g.deactivate') : t('g.reactivate')}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onClick={() => setRemoving(p)}>
                              <Trash2 aria-hidden /> {t('g.delete')}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {shown.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                      {t('empty.noneMatch')}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </QueryState>

      <ProductDialog
        open={editing !== undefined}
        onOpenChange={(o) => !o && setEditing(undefined)}
        product={editing ?? undefined}
        categories={[...new Set(all.map((p) => p.category).filter((c): c is string => !!c))]}
      />
      <RemoveDialog product={removing} onOpenChange={(o) => !o && setRemoving(null)} />
      <ImportDialog
        open={importing}
        onOpenChange={setImporting}
        title={t('import.title')}
        description={t('import.desc')}
        url="/products/import"
        templateFilename="modele-produits.xlsx"
        invalidate={[['products']]}
        noun={{
          one: t('import.noun.one'),
          many: t('import.noun.many'),
          added: t('import.noun.added'),
          addedMany: t('import.noun.addedMany'),
        }}
        hint={t('import.hint')}
      />
    </Page>
  )
}

interface DraftPack {
  name: string
  units: string
}

/** Création ou modification d'un produit, avec ses conditionnements. */
function ProductDialog({
  open,
  onOpenChange,
  product,
  categories,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  product?: Product
  categories: string[]
}) {
  const { t } = useTranslation('products')
  const id = useId()
  const photoAi = useFeature(Feature.PhotoAi)
  const [name, setName] = useState('')
  const [brand, setBrand] = useState('')
  const [category, setCategory] = useState('')
  const [format, setFormat] = useState('')
  const [own, setOwn] = useState(true)
  const [unit, setUnit] = useState(() => t('dialog.defaultUnit'))
  const [packs, setPacks] = useState<DraftPack[]>([])
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    setName(product?.name ?? '')
    setBrand(product?.brand ?? '')
    setCategory(product?.category ?? '')
    setFormat(product?.format ?? '')
    setOwn(product?.own ?? true)
    setUnit(product?.unit ?? t('dialog.defaultUnit'))
    setPacks((product?.packagings ?? []).map((p) => ({ name: p.name, units: String(p.units) })))
    setError(null)
  }, [open, product, t])

  const save = useApiMutation(
    () => {
      const body = {
        name: name.trim(),
        brand: brand.trim() || null,
        category: category.trim() || null,
        format: format.trim() || null,
        own,
        unit: unit.trim(),
        packagings: packs.map((p) => ({ name: p.name.trim(), units: Number(p.units) })),
      }
      return product ? api.patch(`/products/${product.id}`, body) : api.post('/products', body)
    },
    { success: product ? t('toast.updated') : t('toast.added'), invalidate: [['products']], onSuccess: () => onOpenChange(false) },
  )
  const submit = () => {
    if (!name.trim()) return setError(t('err.name'))
    if (!unit.trim()) return setError(t('err.unit'))
    if (packs.some((p) => !p.name.trim() || !Number.isInteger(Number(p.units)) || Number(p.units) < 2)) return setError(t('err.pack'))
    setError(null)
    save.mutate(undefined)
  }
  const unitWord = unit.trim().toLowerCase() || t('dialog.defaultUnitPlural')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{product ? t('dialog.editTitle') : t('dialog.newTitle')}</DialogTitle>
          <DialogDescription>{t('dialog.desc')}</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t('radioAria')}>
            {(
              [
                [true, t('sideChoice.own'), t('sideChoice.ownHint')],
                [false, t('sideChoice.competitor'), t('sideChoice.competitorHint')],
              ] as const
            ).map(([value, label, hint]) => (
              <button
                key={label}
                type="button"
                role="radio"
                aria-checked={own === value}
                onClick={() => setOwn(value)}
                className={cn(
                  'flex flex-col items-start gap-0.5 rounded-md border p-3 text-left text-sm hover:bg-muted/50',
                  own === value && 'border-primary bg-primary/5 ring-1 ring-primary',
                )}
              >
                <span className="font-medium">{label}</span>
                <span className="text-xs text-muted-foreground">{hint}</span>
              </button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
            <Field>
              <FieldLabel htmlFor={`${id}-name`}>{t('field.name')}</FieldLabel>
              <Input
                id={`${id}-name`}
                autoFocus
                placeholder={t('field.namePlaceholder')}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-format`}>{t('field.format')}</FieldLabel>
              <Input id={`${id}-format`} placeholder={t('field.formatPlaceholder')} value={format} onChange={(e) => setFormat(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-brand`}>{t('field.brand')}</FieldLabel>
              <Input id={`${id}-brand`} value={brand} onChange={(e) => setBrand(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-category`}>{t('field.category')}</FieldLabel>
              <Input
                id={`${id}-category`}
                list={`${id}-categories`}
                placeholder={t('field.categoryPlaceholder')}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
              <datalist id={`${id}-categories`}>
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor={`${id}-unit`}>{t('field.baseUnit')}</FieldLabel>
            <Input id={`${id}-unit`} list={`${id}-units`} value={unit} onChange={(e) => setUnit(e.target.value)} className="w-48" />
            <datalist id={`${id}-units`}>
              {PRODUCT_UNITS.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
            <FieldDescription>{t('field.baseUnitHint')}</FieldDescription>
          </Field>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">{t('packs.title')}</p>
              <Button
                size="sm"
                variant="outline"
                disabled={packs.length >= 5}
                onClick={() => setPacks((l) => [...l, { name: '', units: '' }])}
              >
                <Plus aria-hidden /> {t('g.add')}
              </Button>
            </div>
            {packs.length === 0 && (
              <p className="rounded-md border border-dashed p-3 text-center text-sm text-muted-foreground">{t('packs.empty')}</p>
            )}
            {packs.map((p, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input
                  aria-label={t('packs.nameAria', { n: i + 1 })}
                  list={`${id}-packs`}
                  placeholder={t('packs.namePlaceholder')}
                  value={p.name}
                  onChange={(e) => setPacks((l) => l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                  className="flex-1"
                />
                <span className="text-sm text-muted-foreground">=</span>
                <Input
                  aria-label={t('packs.unitsAria', { n: i + 1 })}
                  inputMode="numeric"
                  placeholder="12"
                  value={p.units}
                  onChange={(e) => setPacks((l) => l.map((x, j) => (j === i ? { ...x, units: e.target.value } : x)))}
                  className="w-20"
                />
                <span className="w-20 truncate text-sm text-muted-foreground">{unitWord}</span>
                <Button variant="ghost" size="icon-sm" aria-label={t('g.remove')} onClick={() => setPacks((l) => l.filter((_, j) => j !== i))}>
                  <X aria-hidden />
                </Button>
              </div>
            ))}
            <datalist id={`${id}-packs`}>
              {PACKAGING_NAMES.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </div>
          {product && photoAi && <ReferencePhoto productId={product.id} photoId={product.referencePhotoId ?? null} />}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common:cancel')}
          </Button>
          <Button onClick={submit} disabled={save.isPending}>
            {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {t('common:save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function RemoveDialog({ product, onOpenChange }: { product: Product | null; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation('products')
  const remove = useApiMutation(() => api.delete(`/products/${product!.id}`), {
    success: t('toast.removed'),
    invalidate: [['products']],
    onSuccess: () => onOpenChange(false),
  })
  return (
    <Dialog open={!!product} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('remove.title', { name: product?.name })}</DialogTitle>
          <DialogDescription>{t('remove.desc')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common:cancel')}
          </Button>
          <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate(undefined)}>
            {remove.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {t('remove.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
