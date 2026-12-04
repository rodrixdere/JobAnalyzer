import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import { analysisApi, historyApi, trackerApi } from '../services/api'
import AnilloMatch from '../components/AnilloMatch'
import SelectorCv from '../components/SelectorCv'
import { pildoraMatch } from '../lib/match'
import CumplimientoIcon from '../components/CumplimientoIcon'
import type { Analysis, BreakdownItem, HistoryEntry } from '../types'

function fecha(iso: string) {
  return new Date(iso).toLocaleDateString('es-CR', { day: '2-digit', month: 'short', year: 'numeric' })
}

// La fecha local, no la UTC: toISOString() daría el día anterior toda la tarde.
function hoy() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function HistorialDetalle() {
  const { id = '' } = useParams()
  const [entry, setEntry] = useState<HistoryEntry | null>(null)
  const [analisis, setAnalisis] = useState<Analysis | null>(null)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ofertaAbierta, setOfertaAbierta] = useState(false)
  const [cvElegido, setCvElegido] = useState<string | null>(null)
  const [reanalizando, setReanalizando] = useState(false)
  const [errorCv, setErrorCv] = useState<string | null>(null)

  useEffect(() => {
    setCargando(true)
    historyApi.get(id)
      .then(e => {
        setEntry(e)
        // Se abre en el mejor analisis, que es el que dice si conviene postularse.
        return analysisApi.get(e.best_id).then(setAnalisis)
      })
      .catch(() => setEntry(null))
      .finally(() => setCargando(false))
  }, [id])

  // La misma oferta contra otro CV. El backend la deja en este mismo grupo, asi
  // que alcanza con recargar: no aparece una oferta repetida en el historial.
  async function reanalizar() {
    if (!analisis || reanalizando) return
    setReanalizando(true)
    setErrorCv(null)
    try {
      const nuevo = await analysisApi.reanalyze(analisis.id, cvElegido)
      setAnalisis(nuevo)
      setEntry(await historyApi.get(nuevo.id))
    } catch (e) {
      setErrorCv(e instanceof Error ? e.message : 'No se pudo analizar. Reintenta en un momento.')
    } finally {
      setReanalizando(false)
    }
  }

  async function verAnalisis(analysisId: string) {
    if (analysisId === analisis?.id) return
    try {
      setAnalisis(await analysisApi.get(analysisId))
    } catch (e) {
      setErrorCv(e instanceof Error ? e.message : 'No se pudo abrir ese analisis.')
    }
  }

  // Marca la oferta como enviada. Si nunca estuvo en el tracker la crea ya en
  // Applied; si estaba en Inbox solo le cambia el estado y le pone la fecha.
  async function marcarEnviada() {
    if (!entry || !analisis || guardando) return
    setGuardando(true)
    setError(null)
    try {
      if (entry.application) {
        await trackerApi.update(entry.application.id, { status: 'Applied', date_applied: hoy() })
      } else {
        await trackerApi.create({
          job_title: entry.job_title || 'Sin título',
          company: entry.company || 'Sin empresa',
          status: 'Applied',
          date_applied: hoy(),
          link: entry.source_url,
          keywords: analisis.required_skills,
          notes: `Match ${analisis.match_score}%. ${analisis.summary}`,
          analysis_id: analisis.id,
        })
      }
      setEntry(await historyApi.get(id))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar. Reintentá en un momento.')
    } finally {
      setGuardando(false)
    }
  }

  if (cargando) return <p className="text-sm text-sutil">Cargando…</p>
  if (!entry || !analisis) {
    return (
      <div>
        <Link to="/historial" className="text-sm text-acento hover:underline">← Volver al historial</Link>
        <p className="text-sm text-sutil mt-4">No se encontró esta oferta.</p>
      </div>
    )
  }

  const enviada = entry.application && entry.application.status !== 'Inbox'

  return (
    <div>
      <Link
        to="/historial"
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-texto mb-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento rounded"
      >
        <ArrowLeft className="w-4 h-4" /> Historial
      </Link>

      <div className="bg-surface p-6 rounded-xl shadow-sm border border-borde mb-4">
        <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
          <div className="flex-1 min-w-[240px]">
            <h1 className="text-xl md:text-2xl font-bold text-texto">
              {entry.job_title || 'Sin puesto'}
            </h1>
            <p className="text-muted mt-1">{entry.company || 'Sin empresa'}</p>

            {entry.source_url && (
              <a
                href={entry.source_url}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 mt-2 text-sm text-acento hover:underline break-all"
              >
                Ver la oferta publicada <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            )}
          </div>

          <div className="flex flex-col items-center gap-1">
            <AnilloMatch score={analisis.match_score} tamano="md" />
            <span className="text-xs text-sutil">con {analisis.cv_name || 'el perfil'}</span>
            {analisis.match_score < entry.best_score && (
              <span className="text-xs text-muted">
                mejor: {entry.best_score}% con {entry.best_cv_name || 'el perfil'}
              </span>
            )}
          </div>
        </div>

        <div className="mt-5 pt-5 border-t border-borde-sutil flex flex-wrap items-center gap-3">
          {enviada ? (
            <span className="text-sm text-match-alto font-medium">
              Enviada{entry.application?.date_applied ? ` el ${entry.application.date_applied}` : ''}
              {' · '}estado {entry.application?.status}
            </span>
          ) : (
            <>
              <button
                onClick={marcarEnviada}
                disabled={guardando}
                className="px-5 py-2.5 bg-acento text-sobre-acento rounded-lg text-sm font-semibold transition-colors hover:bg-acento/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento focus-visible:ring-offset-2 disabled:opacity-50"
              >
                {guardando ? 'Guardando…' : 'Ya envié mi postulación'}
              </button>
              <span className="text-sm text-muted">
                {entry.application ? 'Está en el tracker, todavía sin enviar' : 'Todavía no está en el tracker'}
              </span>
            </>
          )}
          <Link to="/tracker" className="text-sm text-acento hover:underline ml-auto">Ver en el tracker</Link>
        </div>

        <p aria-live="polite" className="text-sm">
          {error && <span className="text-match-bajo">{error}</span>}
        </p>
      </div>

      <div className="bg-surface p-6 rounded-xl shadow-sm border border-borde mb-4">
        <h2 className="font-semibold text-texto mb-1">Probar con otro CV</h2>
        <p className="text-sm text-muted mb-4">
          Corre esta misma oferta contra otra versión del CV. El resultado queda acá,
          sumado a los de abajo: no crea una oferta repetida en el historial.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <SelectorCv valor={cvElegido} onChange={setCvElegido} disabled={reanalizando} />
          <button
            onClick={reanalizar}
            disabled={reanalizando}
            className="px-5 py-2.5 bg-acento text-sobre-acento rounded-lg text-sm font-semibold transition-colors hover:bg-acento/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento focus-visible:ring-offset-2 disabled:opacity-50"
          >
            {reanalizando ? 'Analizando…' : 'Analizar de nuevo'}
          </button>
        </div>
        <p aria-live="polite" className="text-sm mt-2">
          {errorCv && <span className="text-match-bajo">{errorCv}</span>}
        </p>
      </div>

      <div className="bg-surface p-6 rounded-xl shadow-sm border border-borde mb-4">
        <h2 className="font-semibold text-texto mb-3">La oferta</h2>
        <p className="text-sm text-texto-2 leading-relaxed whitespace-pre-line">
          {ofertaAbierta ? analisis.job_text : analisis.job_text.slice(0, 700)}
          {!ofertaAbierta && analisis.job_text.length > 700 && '…'}
        </p>
        {analisis.job_text.length > 700 && (
          <button
            onClick={() => setOfertaAbierta(v => !v)}
            className="mt-3 text-sm text-acento hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento rounded"
          >
            {ofertaAbierta ? 'Ver menos' : 'Ver la oferta completa'}
          </button>
        )}
      </div>

      <div className="bg-surface p-6 rounded-xl shadow-sm border border-borde">
        <div className="flex flex-wrap items-center gap-3 mb-1">
          <h2 className="font-semibold text-texto">Compatibilidad</h2>
          <span className="text-xs text-sutil">
            análisis del {fecha(analisis.created_at)} con {analisis.cv_name || 'el perfil'}
          </span>
        </div>
        <p className="text-sm text-texto-2 leading-relaxed mb-4">{analisis.summary}</p>

        {entry.analyses.length > 1 && (
          <div className="mb-5">
            <p className="text-xs font-medium text-texto-2 mb-2">
              Cómo se movió ({entry.analyses.length} análisis) · tocá uno para ver su desglose
            </p>
            <div className="flex flex-wrap gap-2">
              {[...entry.analyses].reverse().map(a => (
                <button
                  key={a.id}
                  onClick={() => verAnalisis(a.id)}
                  aria-current={a.id === analisis.id}
                  className={`text-xs px-2 py-1 rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento ${
                    a.id === analisis.id
                      ? 'bg-surface-3 text-texto ring-1 ring-acento'
                      : 'bg-surface-2 text-texto-2 hover:bg-surface-3'
                  }`}
                >
                  {a.cv_name || 'Perfil'} · {fecha(a.created_at)}:{' '}
                  <b className={pildoraMatch(a.match_score)}>{a.match_score}%</b>
                  {a.id === entry.best_id && <span className="ml-1 text-match-alto">mejor</span>}
                </button>
              ))}
            </div>
          </div>
        )}

        {analisis.breakdown.length > 0 && (
          <div className="mb-5">
            <p className="text-xs font-medium text-texto-2 mb-2">Requisito por requisito</p>
            <ul className="space-y-2">
              {analisis.breakdown.map((b: BreakdownItem, i) => (
                <li key={i} className="border-b border-borde-sutil last:border-0 pb-2 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <CumplimientoIcon estado={b.status} />
                    <span className="text-sm text-texto">{b.requirement}</span>
                    {b.kind === 'must' && (
                      <span className="text-xs px-1.5 py-0.5 rounded bg-surface-3 text-muted">excluyente</span>
                    )}
                    {!b.counts && (
                      <span className="text-xs px-1.5 py-0.5 rounded bg-surface-3 text-muted">no cuenta</span>
                    )}
                    <span className="text-xs text-sutil ml-auto">
                      {b.counts ? `peso ${b.weight}` : 'fuera del puntaje'}
                    </span>
                  </div>
                  {b.evidence && <p className="text-xs text-muted mt-1">{b.evidence}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {analisis.strengths.length > 0 && (
            <div>
              <p className="text-xs font-medium text-match-alto uppercase tracking-wider mb-2">Lo que te acerca</p>
              <ul className="space-y-1">
                {analisis.strengths.map((x, i) => (
                  <li key={i} className="text-sm text-texto-2 flex gap-2">
                    <span className="text-match-alto shrink-0">+</span>{x}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {analisis.blockers.length > 0 && (
            <div>
              <p className="text-xs font-medium text-match-bajo uppercase tracking-wider mb-2">Lo que te aleja</p>
              <ul className="space-y-1">
                {analisis.blockers.map((x, i) => (
                  <li key={i} className="text-sm text-texto-2 flex gap-2">
                    <span className="text-match-bajo shrink-0">-</span>{x}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
