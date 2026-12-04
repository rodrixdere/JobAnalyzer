import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { Search } from 'lucide-react'
import { historyApi } from '../services/api'
import AnilloMatch from '../components/AnilloMatch'
import { pildoraMatch } from '../lib/match'
import BadgeEstado from '../components/BadgeEstado'
import EstadoVacio from '../components/EstadoVacio'
import type { HistoryEntry } from '../types'

function fecha(iso: string) {
  return new Date(iso).toLocaleDateString('es-CR', { day: '2-digit', month: 'short' })
}

export default function Historial() {
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [soloSinPostular, setSoloSinPostular] = useState(false)

  useEffect(() => {
    historyApi.list()
      .then(setEntries)
      .catch(() => setEntries([]))
      .finally(() => setLoading(false))
  }, [])

  // Estar en el tracker no alcanza: en Inbox la oferta esta anotada pero no enviada.
  const enviada = (e: HistoryEntry) => !!e.application && e.application.status !== 'Inbox'

  const visibles = soloSinPostular ? entries.filter(e => !enviada(e)) : entries
  const postuladas = entries.filter(enviada).length

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl md:text-2xl font-bold text-texto">Historial</h1>
        <p className="text-muted mt-1 text-sm">
          Todo lo que analizaste, te hayas postulado o no. Si volviste a analizar una oferta
          con otro CV, manda el mejor match de todos.
        </p>
      </div>

      <div className="bg-surface rounded-xl shadow-sm border border-borde mb-4 p-4 flex flex-wrap items-center gap-4">
        <span className="text-sm text-muted">
          {entries.length} ofertas · {postuladas} enviadas · {entries.length - postuladas} sin enviar
        </span>
        <label className="flex items-center gap-2 text-sm text-texto-2 ml-auto">
          <input
            type="checkbox"
            checked={soloSinPostular}
            onChange={e => setSoloSinPostular(e.target.checked)}
            className="rounded border-borde text-acento focus:ring-acento"
          />
          Solo sin enviar
        </label>
      </div>

      {loading ? (
        <p className="text-sm text-sutil">Cargando…</p>
      ) : visibles.length === 0 ? (
        <div className="bg-surface rounded-xl border border-borde">
          <EstadoVacio
            icono={Search}
            titulo="Todavía no analizaste ninguna oferta"
            detalle="Pegá una oferta o su link en Analizar oferta y acá te va a quedar el registro, con o sin postulación."
            accion={{ texto: 'Analizar una oferta', a: '/compatibility' }}
          />
        </div>
      ) : (
        <div className="space-y-3">
          {visibles.map(e => (
            <div key={e.key} className="bg-surface rounded-xl shadow-sm border border-borde overflow-hidden">
              <Link
                to={`/historial/${e.key}`}
                className="block px-5 py-4 hover:bg-surface-2/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-acento"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <AnilloMatch score={e.best_score} tamano="sm" />
                  {e.analyses.length > 1 && (
                    <span className="text-xs text-muted">
                      {e.analyses.length} análisis · mejor con {e.best_cv_name || 'el perfil'} · desde{' '}
                      <span className={pildoraMatch(e.first_score)}>{e.first_score}%</span>
                      {e.delta !== 0 && (
                        <span className={e.delta > 0 ? 'text-match-alto' : 'text-match-bajo'}>
                          {' '}({e.delta > 0 ? '+' : ''}{e.delta})
                        </span>
                      )}
                    </span>
                  )}
                  <span className="font-medium text-texto">{e.job_title || 'Sin puesto'}</span>
                  <span className="text-sm text-muted">{e.company || 'Sin empresa'}</span>

                  <span className="ml-auto flex items-center gap-3">
                    <span className="text-xs text-sutil">{fecha(e.analyses[0].created_at)}</span>
                    {e.application ? (
                      <BadgeEstado estado={e.application.status} />
                    ) : (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-surface-3 text-muted">
                        Sin postular
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-sutil" />
                  </span>
                </div>
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
