import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2, Upload } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api, errorMessage } from '@/lib/api'
import { useApiMutation } from '@/lib/queries'

interface ImportLine {
  row: number
  name: string | null
  reason: string
  /** Avertissement : code stable traduit ici (le motif serveur reste en français). */
  code?: string
  value?: string
}

export interface ImportResult {
  created: number
  skippedCount: number
  skipped: ImportLine[]
  /** Lignes importées malgré une donnée écartée (ex. téléphone invalide) */
  warningCount?: number
  warnings?: ImportLine[]
  /** Compléments propres à l'import (ex. points de vente : commerciaux, positions) */
  [extra: string]: unknown
}

/** Avertissements à code stable, traduits ici ; sinon le motif du serveur. */
const WARNING_KEYS: Record<string, string> = {
  invalid_phone: 'importDlg.warnInvalidPhone',
  invalid_agent_phone: 'importDlg.warnInvalidAgentPhone',
  agent_not_agent: 'importDlg.warnAgentNotAgent',
  agent_inactive: 'importDlg.warnAgentInactive',
}

function ImportLines({ lines, reason }: { lines: ImportLine[]; reason: (l: ImportLine) => string }) {
  const { t } = useTranslation('shared')
  return (
    <div className="max-h-64 overflow-y-auto rounded-md border">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-muted text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">{t('importDlg.colRow')}</th>
            <th className="px-3 py-2 font-medium">{t('importDlg.colName')}</th>
            <th className="px-3 py-2 font-medium">{t('importDlg.colReason')}</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {lines.map((s) => (
            <tr key={`${s.row}-${s.reason}`}>
              <td className="px-3 py-1.5 tabular-nums">{s.row}</td>
              <td className="px-3 py-1.5">{s.name ?? '—'}</td>
              <td className="px-3 py-1.5 text-muted-foreground">{reason(s)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Import d'une liste Excel ou CSV à partir d'un modèle : les lignes écartées sont listées avec leur motif,
 *  les lignes importées avec une donnée écartée (avertissements) à part. */
export function ImportDialog({
  open,
  onOpenChange,
  title,
  description,
  url,
  templateFilename,
  invalidate,
  noun,
  hint,
  summary,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  /** Ex. /products/import (le modèle : …/template) */
  url: string
  templateFilename: string
  invalidate: string[][]
  /** « produit », « point de vente » : pour le compte rendu */
  noun: { one: string; many: string; added: string; addedMany: string }
  /** Colonnes reconnues */
  hint: string
  /** Compte rendu complémentaire, sous le résultat */
  summary?: (result: ImportResult) => ReactNode
}) {
  const { t } = useTranslation('shared')
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [downloading, setDownloading] = useState(false)
  useEffect(() => {
    if (open) {
      setFile(null)
      setResult(null)
    }
  }, [open])

  const send = useApiMutation(
    async () => {
      const body = new FormData()
      body.append('file', file!)
      return (await api.post<ImportResult>(url, body)).data
    },
    { invalidate, onSuccess: setResult },
  )

  const template = async () => {
    setDownloading(true)
    try {
      const res = await api.get<Blob>(`${url}/template`, { responseType: 'blob' })
      const link = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = link
      a.download = templateFilename
      a.click()
      URL.revokeObjectURL(link)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setDownloading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {result ? (
          <div className="flex flex-col gap-3">
            <p className="flex items-center gap-2 rounded-lg border border-status-active/30 bg-status-active/5 p-3 text-sm">
              <CheckCircle2 className="size-5 shrink-0 text-status-active" aria-hidden />
              <span>
                <strong>{result.created}</strong> {result.created > 1 ? `${noun.many} ${noun.addedMany}` : `${noun.one} ${noun.added}`}
                {result.skippedCount > 0 && t('importDlg.skipped', { count: result.skippedCount })}.
              </span>
            </p>
            {result.skipped.length > 0 && <ImportLines lines={result.skipped} reason={(s) => s.reason} />}
            {!!result.warningCount && (
              <section className="flex flex-col gap-2" aria-labelledby="import-warnings">
                <h3 id="import-warnings" className="flex items-center gap-2 text-sm font-medium text-status-paused">
                  <AlertTriangle className="size-4 shrink-0" aria-hidden />
                  {t('importDlg.warnings', { count: result.warningCount })}
                </h3>
                <ImportLines
                  lines={result.warnings ?? []}
                  reason={(w) =>
                    w.code && WARNING_KEYS[w.code] ? t(WARNING_KEYS[w.code], { value: w.value ?? '' }) : w.reason
                  }
                />
              </section>
            )}
            {summary?.(result)}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <Button variant="outline" className="self-start" onClick={template} disabled={downloading}>
              {downloading ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}
              {t('importDlg.downloadTemplate')}
            </Button>
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="flex flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-center text-sm hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <FileSpreadsheet className="size-8 text-muted-foreground" aria-hidden />
              {file ? <span className="font-medium">{file.name}</span> : <span>{t('importDlg.chooseFile')}</span>}
              <span className="text-xs text-muted-foreground">{hint}</span>
            </button>
            <input
              ref={input}
              type="file"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </div>
        )}
        <DialogFooter>
          {result ? (
            <Button onClick={() => onOpenChange(false)}>{t('close')}</Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {t('common:cancel')}
              </Button>
              <Button disabled={!file || send.isPending} onClick={() => send.mutate(undefined)}>
                {send.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Upload aria-hidden />}
                {t('importDlg.import')}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
