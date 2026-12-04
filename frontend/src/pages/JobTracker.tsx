import { useState, useEffect } from 'react'
import { Plus, ExternalLink, Filter, X, Table2 } from 'lucide-react'
import { analysisApi, trackerApi } from '../services/api'
import AnilloMatch from '../components/AnilloMatch'
import Desplegable from '../components/Desplegable'
import { pildoraMatch } from '../lib/match'
import EstadoVacio from '../components/EstadoVacio'
import { Analysis, JobApplication, JobStatus, JobType } from '../types'

// Los mismos cortes que usa Job Compatibility para el color del match.
// Familia propia, distinta de la del match: son dos cosas que conviven en la
// misma fila y no deberian leerse como si fueran lo mismo.
const STATUS_COLORS: Record<JobStatus, string> = {
  Inbox: 'bg-revision/15 text-revision',
  Applied: 'bg-enviada/15 text-enviada',
  Interview: 'bg-entrevista/15 text-entrevista',
  Offered: 'bg-oferta/15 text-oferta',
  Accepted: 'bg-aceptada/15 text-aceptada',
  Rejected: 'bg-rechazada/15 text-rechazada',
}

const STATUSES: JobStatus[] = ['Inbox', 'Applied', 'Interview', 'Offered', 'Accepted', 'Rejected']

// Solo para mostrar. El valor guardado sigue en ingles: es lo que hay en la base
// y lo que el backend pone por defecto.
const STATUS_LABEL: Record<JobStatus, string> = {
  Inbox: 'Anotada',
  Applied: 'Enviada',
  Interview: 'Entrevista',
  Offered: 'Oferta',
  Accepted: 'Aceptada',
  Rejected: 'Rechazada',
}

const ESTADO_PUNTO: Record<JobStatus, string> = {
  Inbox: 'bg-revision',
  Applied: 'bg-enviada',
  Interview: 'bg-entrevista',
  Offered: 'bg-oferta',
  Accepted: 'bg-aceptada',
  Rejected: 'bg-rechazada',
}

const OPCIONES_ESTADO = STATUSES.map(s => ({ valor: s, etiqueta: STATUS_LABEL[s], punto: ESTADO_PUNTO[s] }))

const TYPE_LABEL: Record<JobType, string> = {
  Remote: 'Remoto',
  Hybrid: 'Hibrido',
  'On-site': 'Presencial',
}
const TYPES: JobType[] = ['Remote', 'Hybrid', 'On-site']

interface JobFormData {
  job_title: string
  company: string
  status: JobStatus
  type: JobType | ''
  date_applied: string
  interview_date: string
  deadline: string
  keywords: string
  link: string
  notes: string
}

const EMPTY_FORM: JobFormData = {
  job_title: '',
  company: '',
  status: 'Inbox',
  type: '',
  date_applied: '',
  interview_date: '',
  deadline: '',
  keywords: '',
  link: '',
  notes: '',
}

export default function JobTracker() {
  const [jobs, setJobs] = useState<JobApplication[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<JobStatus | ''>('')
  const [showModal, setShowModal] = useState(false)
  const [editingJob, setEditingJob] = useState<JobApplication | null>(null)
  const [form, setForm] = useState<JobFormData>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // El score de cada analisis, por id. Es una sola consulta para toda la tabla,
  // en vez de una por fila.
  const [scores, setScores] = useState<Record<string, number>>({})
  const [detalle, setDetalle] = useState<Analysis | null>(null)

  useEffect(() => {
    trackerApi.list()
      .then(setJobs)
      .catch(() => setJobs([]))
      .finally(() => setLoading(false))

    analysisApi.list()
      .then(list => setScores(Object.fromEntries(list.map(a => [a.id, a.match_score]))))
      .catch(() => setScores({}))
  }, [])

  const filtered = jobs.filter(j => {
    const matchText = filter === '' ||
      j.job_title.toLowerCase().includes(filter.toLowerCase()) ||
      j.company.toLowerCase().includes(filter.toLowerCase()) ||
      j.keywords.some(k => k.toLowerCase().includes(filter.toLowerCase()))
    const matchStatus = statusFilter === '' || j.status === statusFilter
    return matchText && matchStatus
  })

  function openCreate() {
    setEditingJob(null)
    setForm(EMPTY_FORM)
    setError(null)
    setShowModal(true)
  }

  function openEdit(job: JobApplication) {
    setEditingJob(job)
    setDetalle(null)
    if (job.analysis_id) {
      analysisApi.get(job.analysis_id).then(setDetalle).catch(() => setDetalle(null))
    }
    setForm({
      job_title: job.job_title,
      company: job.company,
      status: job.status,
      type: job.type || '',
      date_applied: job.date_applied || '',
      interview_date: job.interview_date || '',
      deadline: job.deadline || '',
      keywords: job.keywords.join(', '),
      link: job.link || '',
      notes: job.notes || '',
    })
    setError(null)
    setShowModal(true)
  }

  async function handleSave() {
    if (!form.job_title.trim() || !form.company.trim()) {
      setError('El puesto y la empresa son obligatorios')
      return
    }
    setSaving(true)
    setError(null)

    const data = {
      job_title: form.job_title,
      company: form.company,
      status: form.status,
      type: form.type || undefined,
      date_applied: form.date_applied || undefined,
      interview_date: form.interview_date || undefined,
      deadline: form.deadline || undefined,
      keywords: form.keywords ? form.keywords.split(',').map(k => k.trim()).filter(Boolean) : [],
      link: form.link || undefined,
      notes: form.notes || undefined,
    }

    try {
      if (editingJob) {
        const updated = await trackerApi.update(editingJob.id, data)
        setJobs(prev => prev.map(j => j.id === updated.id ? updated : j))
      } else {
        const created = await trackerApi.create(data)
        setJobs(prev => [created, ...prev])
      }
      setShowModal(false)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    // Borrar era inmediato y sin vuelta atras: se lleva el vinculo al analisis
    // y las fechas cargadas a mano, que no estan en ningun otro lado.
    if (!confirm('Vas a borrar esta postulacion del tracker. No se puede deshacer.')) return
    await trackerApi.delete(id)
    setJobs(prev => prev.filter(j => j.id !== id))
    setShowModal(false)
  }

  async function handleStatusChange(job: JobApplication, status: JobStatus) {
    const updated = await trackerApi.update(job.id, { status })
    setJobs(prev => prev.map(j => j.id === updated.id ? updated : j))
  }

  const modal = showModal && (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50">
      <div className="bg-surface rounded-t-2xl sm:rounded-xl shadow-xl w-full sm:max-w-lg">
        <div className="flex items-center justify-between px-6 py-4 border-b border-borde">
          <h2 className="font-semibold text-texto">{editingJob ? 'Editar postulacion' : 'Nueva postulacion'}</h2>
          <button onClick={() => setShowModal(false)}><X className="w-5 h-5 text-sutil" /></button>
        </div>
        <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-texto-2 mb-1">Puesto *</label>
              <input value={form.job_title} onChange={e => setForm(p => ({ ...p, job_title: e.target.value }))}
                className="w-full px-3 py-2 bg-surface-2 border border-borde rounded-lg text-texto focus:outline-none focus:ring-2 focus:ring-acento text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-texto-2 mb-1">Empresa *</label>
              <input value={form.company} onChange={e => setForm(p => ({ ...p, company: e.target.value }))}
                className="w-full px-3 py-2 bg-surface-2 border border-borde rounded-lg text-texto focus:outline-none focus:ring-2 focus:ring-acento text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-texto-2 mb-1">Estado</label>
              <Desplegable
                valor={form.status}
                opciones={OPCIONES_ESTADO}
                onCambio={v => setForm(p => ({ ...p, status: v }))}
                ariaLabel="Estado de la postulación"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-texto-2 mb-1">Tipo</label>
              <Desplegable
                valor={form.type}
                opciones={TYPES.map(t => ({ valor: t, etiqueta: TYPE_LABEL[t] }))}
                onCambio={v => setForm(p => ({ ...p, type: v }))}
                marcador="Elegí el tipo"
                ariaLabel="Modalidad"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-texto-2 mb-1">Fecha de envio</label>
              <input type="date" value={form.date_applied} onChange={e => setForm(p => ({ ...p, date_applied: e.target.value }))}
                className="w-full px-3 py-2 bg-surface-2 border border-borde rounded-lg text-texto focus:outline-none focus:ring-2 focus:ring-acento text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-texto-2 mb-1">Fecha de entrevista</label>
              <input type="date" value={form.interview_date} onChange={e => setForm(p => ({ ...p, interview_date: e.target.value }))}
                className="w-full px-3 py-2 bg-surface-2 border border-borde rounded-lg text-texto focus:outline-none focus:ring-2 focus:ring-acento text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-texto-2 mb-1">Fecha limite</label>
              <input type="date" value={form.deadline} onChange={e => setForm(p => ({ ...p, deadline: e.target.value }))}
                className="w-full px-3 py-2 bg-surface-2 border border-borde rounded-lg text-texto focus:outline-none focus:ring-2 focus:ring-acento text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-texto-2 mb-1">Keywords, separadas por coma</label>
            <input value={form.keywords} onChange={e => setForm(p => ({ ...p, keywords: e.target.value }))}
              placeholder="React, TypeScript, Node.js"
              className="w-full px-3 py-2 bg-surface-2 border border-borde rounded-lg text-texto focus:outline-none focus:ring-2 focus:ring-acento text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-texto-2 mb-1">Link</label>
            <input value={form.link} onChange={e => setForm(p => ({ ...p, link: e.target.value }))}
              placeholder="https://..."
              className="w-full px-3 py-2 bg-surface-2 border border-borde rounded-lg text-texto focus:outline-none focus:ring-2 focus:ring-acento text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-texto-2 mb-1">Notas</label>
            <textarea value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))}
              rows={3}
              className="w-full px-3 py-2 bg-surface-2 border border-borde rounded-lg focus:outline-none focus:ring-2 focus:ring-acento text-sm resize-none" />
          </div>
          {detalle && (
            <div className="border-t border-borde pt-4">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs font-medium text-texto-2">Análisis de compatibilidad</span>
                <span className={`text-xs ${pildoraMatch(detalle.match_score)}`}>
                  {detalle.match_score}%
                </span>
                <span className="text-xs text-sutil">
                  {new Date(detalle.created_at).toLocaleDateString()}
                </span>
              </div>
              <p className="text-sm text-texto-2 leading-relaxed mb-3">{detalle.summary}</p>

              {detalle.strengths.length > 0 && (
                <ul className="space-y-1 mb-2">
                  {detalle.strengths.map((x, i) => (
                    <li key={i} className="text-xs text-texto-2 flex gap-2">
                      <span className="text-match-alto shrink-0">+</span>{x}
                    </li>
                  ))}
                </ul>
              )}
              {detalle.blockers.length > 0 && (
                <ul className="space-y-1">
                  {detalle.blockers.map((x, i) => (
                    <li key={i} className="text-xs text-texto-2 flex gap-2">
                      <span className="text-match-bajo shrink-0">-</span>{x}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {error && <p className="text-match-bajo text-sm">{error}</p>}
        </div>
        <div className="flex items-center justify-between px-6 py-4 border-t border-borde">
          {editingJob ? (
            <button onClick={() => handleDelete(editingJob.id)} className="text-match-bajo hover:text-match-bajo text-sm">Borrar</button>
          ) : <div />}
          <div className="flex gap-3">
            <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm text-muted">Cancelar</button>
            <button onClick={handleSave} disabled={saving}
              className="px-4 py-2 bg-acento text-sobre-acento rounded-lg hover:bg-acento/90 transition-colors text-sm font-semibold disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento focus-visible:ring-offset-1">
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-texto">Postulaciones</h1>
          <p className="text-muted mt-1 text-sm">Todo lo que enviaste y en qué anda cada una</p>
        </div>
        <button onClick={openCreate}
          className="flex items-center gap-2 px-3 md:px-4 py-2 bg-acento text-sobre-acento rounded-lg hover:bg-acento/90 transition-colors text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento focus-visible:ring-offset-1">
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">Nueva</span>
        </button>
      </div>

      <div className="bg-surface rounded-xl shadow-sm border border-borde mb-4 p-3 md:p-4 flex items-center gap-3">
        <Filter className="w-4 h-4 text-sutil shrink-0" />
        <input type="text" value={filter} onChange={e => setFilter(e.target.value)}
          placeholder="Buscar por puesto, empresa o keyword…"
          className="flex-1 px-3 py-2 bg-surface-2 border border-borde rounded-lg focus:outline-none focus:ring-2 focus:ring-acento text-sm min-w-0" />
        <div className="shrink-0 w-40">
          <Desplegable
            valor={statusFilter}
            opciones={[{ valor: '' as JobStatus | '', etiqueta: 'Todos' }, ...OPCIONES_ESTADO]}
            onCambio={setStatusFilter}
            ariaLabel="Filtrar por estado"
          />
        </div>
      </div>

      {/* Desktop table */}
      <div className="hidden md:block bg-surface rounded-xl shadow-sm border border-borde overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-surface-2 border-b border-borde">
              <tr>
                {['Puesto', 'Empresa', 'Estado', 'Modalidad', 'Enviada', 'Entrevista', 'Fecha límite', 'Keywords', 'Link'].map(h => (
                  <th key={h} className="text-left px-5 py-4 text-xs font-semibold text-muted uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} className="px-6 py-8 text-center text-sm text-sutil">Cargando…</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={9}>
                  <EstadoVacio
                    icono={Table2}
                    titulo="No hay postulaciones"
                    detalle="Cuando marques una oferta como enviada desde el historial, aparece acá con su match."
                    accion={{ texto: 'Ir al historial', a: '/historial' }}
                  />
                </td></tr>
              ) : filtered.map(job => (
                <tr key={job.id} onClick={() => openEdit(job)}
                  className="border-b border-borde-sutil last:border-0 hover:bg-surface-2/50 transition-colors cursor-pointer">
                  <td className="px-5 py-4 text-sm font-medium text-texto">
                    <span className="flex items-center gap-2">
                      {job.job_title}
                      {job.analysis_id && scores[job.analysis_id] !== undefined && (
                        <span className={`text-xs ${pildoraMatch(scores[job.analysis_id])}`}>
                          {scores[job.analysis_id]}%
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-sm text-muted">{job.company}</td>
                  <td className="px-5 py-4" onClick={e => e.stopPropagation()}>
                    <Desplegable
                      valor={job.status}
                      opciones={OPCIONES_ESTADO}
                      onCambio={v => handleStatusChange(job, v)}
                      ariaLabel={`Estado de ${job.job_title}`}
                      clases={`${STATUS_COLORS[job.status]} inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full cursor-pointer transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento focus-visible:ring-offset-1`}
                    />
                  </td>
                  <td className="px-5 py-4 text-sm text-muted">{job.type || '-'}</td>
                  <td className="px-5 py-4 text-sm text-muted">{job.date_applied || '-'}</td>
                  <td className="px-5 py-4 text-sm text-muted">{job.interview_date || '-'}</td>
                  <td className="px-5 py-4 text-sm text-muted">{job.deadline || '-'}</td>
                  <td className="px-5 py-4">
                    <div className="flex flex-wrap gap-1">
                      {job.keywords.slice(0, 2).map(k => (
                        <span key={k} className="text-xs px-2 py-0.5 bg-surface-3 text-texto-2 rounded">{k}</span>
                      ))}
                      {job.keywords.length > 2 && (
                        <span className="text-xs px-2 py-0.5 bg-surface-3 text-texto-2 rounded">+{job.keywords.length - 2}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-4" onClick={e => e.stopPropagation()}>
                    {job.link && (
                      <a href={job.link} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="w-4 h-4 text-acento" />
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile cards */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <p className="text-center text-sm text-sutil py-8">Cargando…</p>
        ) : filtered.length === 0 ? (
          <p className="text-center text-sm text-sutil py-8">No hay postulaciones. Agregá la primera.</p>
        ) : filtered.map(job => (
          <div key={job.id} onClick={() => openEdit(job)}
            className="bg-surface rounded-xl shadow-sm border border-borde p-4 cursor-pointer hover:border-borde transition-colors">
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-texto truncate">{job.job_title}</p>
                <p className="text-xs text-muted mt-0.5">{job.company}</p>
              </div>
              <div className="flex items-center gap-2 ml-2" onClick={e => e.stopPropagation()}>
                <Desplegable
                  valor={job.status}
                  opciones={OPCIONES_ESTADO}
                  onCambio={v => handleStatusChange(job, v)}
                  ariaLabel={`Estado de ${job.job_title}`}
                  clases={`${STATUS_COLORS[job.status]} inline-flex items-center gap-1.5 text-xs font-medium px-2 py-1 rounded-full cursor-pointer transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento focus-visible:ring-offset-1`}
                />
                {job.link && (
                  <a href={job.link} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}>
                    <ExternalLink className="w-4 h-4 text-acento" />
                  </a>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mt-2">
              {job.type && (
                <span className="text-xs px-2 py-0.5 bg-surface-3 text-texto-2 rounded">{job.type}</span>
              )}
              {job.keywords.slice(0, 3).map(k => (
                <span key={k} className="text-xs px-2 py-0.5 bg-surface-3 text-texto-2 rounded">{k}</span>
              ))}
            </div>
            {job.date_applied && (
              <p className="text-xs text-sutil mt-2">Applied: {job.date_applied}</p>
            )}
          </div>
        ))}
      </div>

      {modal}
    </div>
  )
}