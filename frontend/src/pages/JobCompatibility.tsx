import { useState } from 'react'
import { Link } from 'react-router-dom'
import { analysisApi, trackerApi } from '../services/api'
import AnilloMatch from '../components/AnilloMatch'
import SelectorCv from '../components/SelectorCv'
import CumplimientoIcon from '../components/CumplimientoIcon'
import { pildoraMatch } from '../lib/match'
import type { Analysis, BreakdownItem, JobApplication, RequirementStatus } from '../types'

type Mode = 'text' | 'url'

// Mismos factores que usa el backend en llm.py: si cambian allá, cambian acá.
const FILL: Record<RequirementStatus, number> = { met: 1, partial: 0.5, missing: 0 }
const ANIOS_QUE_PESAN = 4

const STATUS_LABEL: Record<RequirementStatus, string> = {
  met: 'Cumplís',
  partial: 'A medias',
  missing: 'No cumplís',
}

const STATUS_STYLE: Record<RequirementStatus, string> = {
  met: 'bg-match-alto/15 text-match-alto',
  partial: 'bg-match-medio/15 text-match-medio',
  missing: 'bg-match-bajo/15 text-match-bajo',
}

const BAR_STYLE: Record<RequirementStatus, string> = {
  met: 'bg-match-alto',
  partial: 'bg-match-medio',
  missing: 'bg-match-bajo',
}

// La fecha de hoy en YYYY-MM-DD tomada del huso local. toISOString() daria el
// dia anterior toda la tarde en Costa Rica, que es UTC-6.
function hoy() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Dos ofertas son la misma si comparten el link, y si no hay link, si coinciden
// puesto y empresa. Cuando el analisis viene sin ninguno de los tres datos no
// hay con que comparar: se deja crear, porque marcar duplicado ahi confundiria
// dos ofertas distintas pegadas como texto suelto.
function yaEstaEnTracker(jobs: JobApplication[], analysis: Analysis) {
  if (analysis.source_url) {
    return jobs.find(j => j.link === analysis.source_url)
  }
  if (analysis.job_title && analysis.company) {
    return jobs.find(j => j.job_title === analysis.job_title && j.company === analysis.company)
  }
  return undefined
}

export default function JobCompatibility() {
  const [mode, setMode] = useState<Mode>('text')
  const [jobText, setJobText] = useState('')
  const [jobUrl, setJobUrl] = useState('')
  const [result, setResult] = useState<Analysis | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<'nuevo' | 'ya-estaba' | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [cvElegido, setCvElegido] = useState<string | null>(null)

  const input = mode === 'text' ? jobText : jobUrl
  const canAnalyze = input.trim().length > 0 && !loading

  async function handleAnalyze() {
    if (!canAnalyze) return
    setLoading(true)
    setError(null)
    setSaved(null)
    setSaveError(null)
    try {
      const data =
        mode === 'text'
          ? await analysisApi.create(jobText, cvElegido)
          : await analysisApi.createFromUrl(jobUrl, cvElegido)
      setResult(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error desconocido')
    } finally {
      setLoading(false)
    }
  }

  // Pasa la oferta analizada al tracker sin volver a tipearla. Si ya esta, no
  // crea una segunda: el punto es no cargar la misma informacion dos veces.
  async function handleYaMePostule() {
    if (!result || saving) return
    setSaving(true)
    setSaveError(null)
    try {
      const jobs = await trackerApi.list()
      if (yaEstaEnTracker(jobs, result)) {
        setSaved('ya-estaba')
        return
      }
      await trackerApi.create({
        job_title: result.job_title || 'Sin título',
        company: result.company || 'Sin empresa',
        status: 'Applied',
        date_applied: hoy(),
        link: result.source_url,
        keywords: result.required_skills,
        notes: `Match ${result.match_score}%. ${result.summary}`,
        analysis_id: result.id,
      })
      setSaved('nuevo')
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'No se pudo guardar. Reintentá en un momento.')
    } finally {
      setSaving(false)
    }
  }

  const breakdown = result?.breakdown ?? []

  // Los años y la logística casi nunca entran al puntaje, así que tampoco entran
  // al divisor: el 100% se reparte solo entre los requisitos que sí cuentan.
  const totalWeight = breakdown.reduce((sum, b) => (b.counts ? sum + b.weight : sum), 0)

  // Cuántos puntos aporta cada requisito al total. Los aportes suman el score.
  const share = (item: BreakdownItem) =>
    !item.counts || totalWeight === 0 ? 0 : (item.weight / totalWeight) * 100
  const points = (item: BreakdownItem) => share(item) * FILL[item.status]

  // Los excluyentes sin cumplir no topean el score: se avisan aparte.
  const mustsFaltantes = breakdown.filter(b => b.kind === 'must' && b.status === 'missing')

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl md:text-2xl font-bold text-texto">Analizar oferta</h1>
        <p className="text-muted mt-1 text-sm">Pegá una oferta o su link y mirá qué tanto encajás.</p>
      </div>

      <div className="bg-surface p-5 rounded-xl shadow-sm border border-borde mb-5">
        <div className="flex gap-1 p-1 bg-surface-2 rounded-lg mb-4 w-full sm:w-auto sm:inline-flex">
          {(['text', 'url'] as Mode[]).map(m => (
            <button
              key={m}
              onClick={() => { setMode(m); setError(null) }}
              className={`flex-1 sm:flex-none px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                mode === m ? 'bg-surface text-texto shadow-sm' : 'text-muted hover:text-texto'
              }`}
            >
              {m === 'text' ? 'Pegar texto' : 'Desde un link'}
            </button>
          ))}
        </div>

        {mode === 'text' ? (
          <>
            <label className="block text-sm font-medium text-texto-2 mb-2">Texto de la oferta</label>
            <textarea
              value={jobText}
              onChange={e => setJobText(e.target.value)}
              placeholder="Pegá acá el texto de la oferta…"
              rows={6}
              className="w-full px-4 py-3 bg-surface-2 border border-borde rounded-lg focus:outline-none focus:ring-2 focus:ring-acento resize-none text-sm"
            />
          </>
        ) : (
          <>
            <label className="block text-sm font-medium text-texto-2 mb-2">Link de la oferta</label>
            <input
              type="url"
              inputMode="url"
              value={jobUrl}
              onChange={e => setJobUrl(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleAnalyze() }}
              placeholder="https://..."
              className="w-full px-4 py-3 bg-surface-2 border border-borde rounded-lg focus:outline-none focus:ring-2 focus:ring-acento text-sm"
            />
            <p className="text-xs text-sutil mt-2">
              Algunos portales bloquean la lectura automática o cargan la oferta con JavaScript.
              Si falla, pegá el texto.
            </p>
          </>
        )}

        {error && <p className="text-match-bajo text-sm mt-2 whitespace-pre-line">{error}</p>}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <SelectorCv valor={cvElegido} onChange={setCvElegido} disabled={loading} />
          <button
            onClick={handleAnalyze}
            disabled={!canAnalyze}
            className="w-full md:w-auto px-6 py-2.5 bg-acento text-sobre-acento rounded-lg hover:bg-acento/90 transition-colors text-sm font-semibold disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento focus-visible:ring-offset-1"
          >
            {loading ? 'Analizando…' : 'Analizar'}
          </button>
        </div>
      </div>

      {result && (
        <div className="space-y-4">
          <div className="bg-surface p-6 rounded-xl shadow-sm border border-borde">
            <div className="flex flex-col sm:flex-row items-center gap-6">
              <AnilloMatch score={result.match_score} tamano="lg" etiqueta="Match" />
              <div className="flex-1 text-center sm:text-left">
                <h2 className="font-semibold text-texto text-lg mb-2">
                  {result.job_title || 'Sin puesto'}{result.company ? ` at ${result.company}` : ''}
                </h2>
                <p className="text-texto-2 text-sm leading-relaxed">{result.summary}</p>
                <p className="text-xs text-sutil mt-1">Analizado con {result.cv_name || 'tu perfil'}</p>
                {result.source_url && (
                  <a
                    href={result.source_url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-block mt-2 text-xs text-acento hover:underline break-all"
                  >
                    {result.source_url}
                  </a>
                )}

                <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-3">
                  <button
                    onClick={handleYaMePostule}
                    disabled={saving || saved !== null}
                    className="px-5 py-2.5 bg-surface border border-acento text-acento rounded-lg text-sm font-semibold transition-colors hover:bg-acento hover:text-texto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento focus-visible:ring-offset-2 disabled:opacity-50 disabled:hover:bg-surface disabled:hover:text-acento"
                  >
                    {saving ? 'Guardando…' : 'Ya me postulé'}
                  </button>

                  <p aria-live="polite" className="text-sm">
                    {saved === 'nuevo' && (
                      <span className="text-match-alto">
                        Guardado en el tracker como Applied.{' '}
                        <Link to="/tracker" className="underline hover:text-match-alto">Verlo</Link>
                      </span>
                    )}
                    {saved === 'ya-estaba' && (
                      <span className="text-muted">
                        Esta oferta ya estaba en el tracker.{' '}
                        <Link to="/tracker" className="underline hover:text-texto">Verla</Link>
                      </span>
                    )}
                    {saveError && <span className="text-match-bajo">{saveError}</span>}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {(result.strengths.length > 0 || result.blockers.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {result.strengths.length > 0 && (
                <div className="bg-surface p-5 rounded-xl shadow-sm border border-borde">
                  <h3 className="text-xs font-medium text-match-alto uppercase tracking-wider mb-3">Lo que te acerca</h3>
                  <ul className="space-y-2">
                    {result.strengths.map((s, i) => (
                      <li key={i} className="text-sm text-texto-2 flex gap-2">
                        <span className="text-match-alto shrink-0">+</span>{s}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {result.blockers.length > 0 && (
                <div className="bg-surface p-5 rounded-xl shadow-sm border border-borde">
                  <h3 className="text-xs font-medium text-match-bajo uppercase tracking-wider mb-3">Lo que te aleja</h3>
                  <ul className="space-y-2">
                    {result.blockers.map((s, i) => (
                      <li key={i} className="text-sm text-texto-2 flex gap-2">
                        <span className="text-match-bajo shrink-0">-</span>{s}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {breakdown.length > 0 && (
            <div className="bg-surface p-5 rounded-xl shadow-sm border border-borde">
              <div className="flex items-baseline justify-between gap-3 mb-1">
                <h3 className="text-xs font-medium text-muted uppercase tracking-wider">
                  De dónde sale el <span className={pildoraMatch(result.match_score)}>{result.match_score}%</span>
                </h3>
                <span className="text-xs text-sutil shrink-0">{breakdown.length} requisitos</span>
              </div>
              <p className="text-xs text-sutil mb-4">
                Cada requisito aporta según su peso y según cuánto lo cumplas.
                Cumplirlo entero suma todo su peso, a medias suma la mitad.
                Solo puntúa lo que sabés hacer: dónde y cuándo se trabaja queda fuera, y los años
                también, salvo que pidan {ANIOS_QUE_PESAN} o más y además te falte algo del puesto.
              </p>

              <div className="divide-y divide-borde-sutil">
                {breakdown.map((item, i) => (
                  <div key={i} className="py-3 first:pt-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-medium text-texto">{item.requirement}</span>
                          {item.kind === 'must' && (
                            <span className="px-2 py-0.5 bg-texto text-surface rounded text-[10px] uppercase tracking-wide shrink-0">
                              Excluyente
                            </span>
                          )}
                          {!item.counts && (
                            <span className="px-2 py-0.5 bg-surface-2 text-muted rounded text-[10px] uppercase tracking-wide shrink-0">
                              No cuenta
                            </span>
                          )}
                        </div>
                        {item.evidence && <p className="text-xs text-muted mt-1">{item.evidence}</p>}
                      </div>
                      <div className="text-right shrink-0">
                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium ${STATUS_STYLE[item.status]}`}>
                          <CumplimientoIcon estado={item.status} />
                          {STATUS_LABEL[item.status]}
                        </span>
                        <div className="text-xs text-sutil mt-1 tabular-nums">
                          {item.counts
                            ? `+${points(item).toFixed(0)} de ${share(item).toFixed(0)}`
                            : 'fuera del puntaje'}
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 h-1.5 bg-surface-2 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${BAR_STYLE[item.status]}`}
                        style={{ width: `${points(item)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {mustsFaltantes.length > 0 && (
                <div className="mt-4 pt-3 border-t border-borde-sutil text-xs text-texto-2">
                  <p>
                    {mustsFaltantes.length === 1
                      ? 'Hay un excluyente que no cumplís:'
                      : `Hay ${mustsFaltantes.length} excluyentes que no cumplís:`}
                  </p>
                  <ul className="mt-1 list-disc pl-4">
                    {mustsFaltantes.map((b, i) => (
                      <li key={i}><strong>{b.requirement}</strong></li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-surface p-5 rounded-xl shadow-sm border border-borde">
              <h3 className="text-xs font-medium text-muted uppercase tracking-wider mb-3">Lo que pide la oferta</h3>
              <div className="flex flex-wrap gap-2">
                {result.required_skills.map(s => (
                  <span key={s} className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs">{s}</span>
                ))}
              </div>
            </div>
            <div className="bg-surface p-5 rounded-xl shadow-sm border border-borde">
              <h3 className="text-xs font-medium text-match-alto uppercase tracking-wider mb-3">You Have</h3>
              <div className="flex flex-wrap gap-2">
                {result.matching_skills.map(s => (
                  <span key={s} className="px-3 py-1 bg-match-alto/15 text-match-alto rounded-full text-xs">{s}</span>
                ))}
              </div>
            </div>
            <div className="bg-surface p-5 rounded-xl shadow-sm border border-borde">
              <h3 className="text-xs font-medium text-orange-600 uppercase tracking-wider mb-3">You're Missing</h3>
              <div className="flex flex-wrap gap-2">
                {result.missing_skills.map(s => (
                  <span key={s} className="px-3 py-1 bg-orange-100 text-orange-700 rounded-full text-xs">{s}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {!result && !loading && (
        <div className="bg-surface p-10 rounded-xl shadow-sm border border-borde text-center">
          <p className="text-sutil text-sm">Paste a job description above and click "Analyze Compatibility" to see your match score</p>
        </div>
      )}
    </div>
  )
}
