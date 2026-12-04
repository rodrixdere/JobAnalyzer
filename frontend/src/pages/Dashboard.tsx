import { useState, useEffect } from 'react'
import { Briefcase, Calendar, TrendingUp, Clock, Search } from 'lucide-react'
import { analysisApi, trackerApi } from '../services/api'
import AnilloMatch from '../components/AnilloMatch'
import { tonoIcono } from '../lib/match'
import BadgeEstado from '../components/BadgeEstado'
import EstadoVacio from '../components/EstadoVacio'
import { AnalysisListItem, JobApplication } from '../types'

export default function Dashboard() {
  const [analyses, setAnalyses] = useState<AnalysisListItem[]>([])
  const [jobs, setJobs] = useState<JobApplication[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      analysisApi.list().catch(() => []),
      trackerApi.list().catch(() => []),
    ]).then(([a, j]) => {
      setAnalyses(a)
      setJobs(j)
      setLoading(false)
    })
  }, [])

  const totalApplications = jobs.length
  const interviews = jobs.filter(j => j.status === 'Interview').length
  const avgScore = analyses.length
    ? Math.round(analyses.reduce((acc, a) => acc + a.match_score, 0) / analyses.length)
    : 0
  const pending = jobs.filter(j => j.status === 'Applied' || j.status === 'Inbox').length

  const stats = [
    { label: 'Postulaciones', value: String(totalApplications), icon: Briefcase, color: 'bg-enviada/15 text-enviada' },
    { label: 'Entrevistas agendadas', value: String(interviews), icon: Calendar, color: 'bg-entrevista/15 text-entrevista' },
    // El único que cambia de color según su valor: el icono lleva la banda y el
    // número queda en color de texto, que a ese tamaño es lo que se lee.
    { label: 'Match promedio', value: `${avgScore}%`, icon: TrendingUp, color: tonoIcono(avgScore) },
    { label: 'Esperando respuesta', value: String(pending), icon: Clock, color: 'bg-match-medio/15 text-match-medio' },
  ]

  const STATUS_COLORS: Record<string, string> = {
    Inbox: 'bg-revision/15 text-revision',
    Applied: 'bg-enviada/15 text-enviada',
    Interview: 'bg-entrevista/15 text-entrevista',
    Offered: 'bg-oferta/15 text-oferta',
    Accepted: 'bg-aceptada/15 text-aceptada',
    Rejected: 'bg-rechazada/15 text-rechazada',
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-sutil text-sm">Cargando…</p>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl md:text-2xl font-bold text-texto">Inicio</h1>
        <p className="text-muted mt-1 text-sm">Cómo viene la búsqueda.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {stats.map(stat => {
          const Icon = stat.icon
          return (
            <div key={stat.label} className="bg-surface p-4 md:p-6 rounded-xl shadow-sm border border-borde">
              <div className={`${stat.color} w-10 h-10 rounded-lg flex items-center justify-center mb-3`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="text-2xl md:text-3xl font-bold text-texto mb-1">{stat.value}</div>
              <div className="text-xs md:text-sm text-muted">{stat.label}</div>
            </div>
          )
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-surface p-6 rounded-xl shadow-sm border border-borde">
          <h2 className="font-semibold text-texto mb-4">Últimas postulaciones</h2>
          {jobs.length === 0 ? (
            <EstadoVacio
              icono={Briefcase}
              titulo="Todavía no cargaste ninguna postulación"
              detalle="Cuando marques una oferta como enviada, va a aparecer acá."
              accion={{ texto: 'Ver el historial', a: '/historial' }}
            />
          ) : (
            <div className="space-y-4">
              {jobs.slice(0, 4).map(job => (
                <div key={job.id} className="flex items-center justify-between pb-4 border-b border-borde-sutil last:border-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="text-sm font-medium text-texto truncate">{job.job_title}</span>
                      <BadgeEstado estado={job.status} />
                    </div>
                    <p className="text-xs text-muted truncate">{job.company}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-surface p-6 rounded-xl shadow-sm border border-borde">
          <h2 className="font-semibold text-texto mb-4">Últimos análisis</h2>
          {analyses.length === 0 ? (
            <EstadoVacio
              icono={Search}
              titulo="Todavía no analizaste ninguna oferta"
              detalle="Pegá una oferta y vas a ver acá qué tanto encajás."
              accion={{ texto: 'Analizar una oferta', a: '/compatibility' }}
            />
          ) : (
            <div className="space-y-4">
              {analyses.slice(0, 4).map(item => (
                <div key={item.id} className="flex items-center justify-between pb-4 border-b border-borde-sutil last:border-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-texto truncate">{item.job_title || 'Sin puesto'}</p>
                    <p className="text-xs text-muted truncate">{item.company || 'Sin empresa'}</p>
                  </div>
                  <div className="ml-3">
                    <AnilloMatch score={item.match_score} tamano="sm" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}