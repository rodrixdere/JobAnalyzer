import { useState, useEffect } from 'react'
import { Plus, X, ShieldOff, Shield, Trash2, Users, UserCheck, UserX, ShieldCheck, Eye, EyeOff } from 'lucide-react'
import { AdminUserResponse } from '../types'

const adminApi = {
  list: () => fetch('/api/admin/users', {
    headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
  }).then(r => r.json()) as Promise<AdminUserResponse[]>,

  create: (email: string, password: string, is_admin: boolean) =>
    fetch('/api/admin/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${localStorage.getItem('token')}`,
      },
      body: JSON.stringify({ email, password, is_admin }),
    }).then(r => r.json()) as Promise<AdminUserResponse>,

  toggle: (id: string, is_active: boolean) =>
    fetch(`/api/admin/users/${id}/toggle`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${localStorage.getItem('token')}`,
      },
      body: JSON.stringify({ is_active }),
    }).then(r => r.json()) as Promise<AdminUserResponse>,

  delete: (id: string) =>
    fetch(`/api/admin/users/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
    }),
}

const stats = (total: number, active: number, paused: number, admins: number) => [
  { label: 'Usuarios', value: total, color: 'bg-enviada/15 text-enviada', icon: Users },
  { label: 'Activos', value: active, color: 'bg-match-alto/15 text-match-alto', icon: UserCheck },
  { label: 'Desactivados', value: paused, color: 'bg-match-medio/15 text-match-medio', icon: UserX },
  { label: 'Administradores', value: admins, color: 'bg-entrevista/15 text-entrevista', icon: ShieldCheck },
]

export default function AdminPanel() {
  const [users, setUsers] = useState<AdminUserResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState({ email: '', password: '', is_admin: false })
  const [showPassword, setShowPassword] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    adminApi.list()
      .then(setUsers)
      .catch(() => setUsers([]))
      .finally(() => setLoading(false))
  }, [])

  async function handleCreate() {
    if (!form.email.trim() || !form.password.trim()) {
      setError('El correo y la contraseña son obligatorios')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const user = await adminApi.create(form.email, form.password, form.is_admin)
      setUsers(prev => [user, ...prev])
      setShowModal(false)
      setForm({ email: '', password: '', is_admin: false })
    } catch (e: any) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleToggle(user: AdminUserResponse) {
    const updated = await adminApi.toggle(user.id, !user.is_active)
    setUsers(prev => prev.map(u => u.id === updated.id ? updated : u))
  }

  async function handleDelete(id: string) {
    if (!confirm('Vas a borrar este usuario y todo lo suyo. No se puede deshacer.')) return
    await adminApi.delete(id)
    setUsers(prev => prev.filter(u => u.id !== id))
  }

  function formatDate(date: string | null) {
    if (!date) return 'Nunca'
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
    })
  }

  const totalUsers = users.length
  const activeUsers = users.filter(u => u.is_active).length
  const pausedUsers = users.filter(u => !u.is_active).length
  const adminUsers = users.filter(u => u.is_admin).length

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-texto">Administración</h1>
          <p className="text-muted mt-1 text-sm">Los usuarios de la app y su estado.</p>
        </div>
        <button
          onClick={() => { setShowModal(true); setError(null) }}
          className="flex items-center gap-2 px-3 md:px-4 py-2 bg-acento text-sobre-acento rounded-lg hover:bg-acento/90 transition-colors text-sm font-semibold"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">Nuevo usuario</span>
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {stats(totalUsers, activeUsers, pausedUsers, adminUsers).map(stat => {
          const Icon = stat.icon
          return (
            <div key={stat.label} className="bg-surface p-4 md:p-6 rounded-xl shadow-sm border border-borde">
              <div className={`${stat.color} w-10 h-10 rounded-lg mb-3 flex items-center justify-center`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="text-2xl md:text-3xl font-bold text-texto mb-1">{stat.value}</div>
              <div className="text-xs md:text-sm text-muted">{stat.label}</div>
            </div>
          )
        })}
      </div>

      {/* Desktop table */}
      <div className="hidden md:block bg-surface rounded-xl shadow-sm border border-borde overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-surface-2 border-b border-borde">
              <tr>
                {['Correo', 'Estado', 'Role', 'Última vez', 'Alta', 'Acciones'].map(h => (
                  <th key={h} className="text-left px-6 py-4 text-xs font-semibold text-muted uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-6 py-8 text-center text-sm text-sutil">Cargando…</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={6} className="px-6 py-8 text-center text-sm text-sutil">No hay usuarios.</td></tr>
              ) : users.map(user => (
                <tr key={user.id} className="border-b border-borde-sutil last:border-0 hover:bg-surface-2/30 transition-colors">
                  <td className="px-6 py-4 text-sm font-medium text-texto">{user.email}</td>
                  <td className="px-6 py-4">
                    <span className={`text-xs px-3 py-1 rounded-full font-medium ${user.is_active ? 'bg-match-alto/15 text-match-alto' : 'bg-match-bajo/15 text-match-bajo'}`}>
                      {user.is_active ? 'Activo' : 'Desactivado'}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`text-xs px-3 py-1 rounded-full font-medium ${user.is_admin ? 'bg-purple-100 text-purple-700' : 'bg-surface-3 text-texto-2'}`}>
                      {user.is_admin ? 'Admin' : 'User'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-muted">{formatDate(user.last_seen)}</td>
                  <td className="px-6 py-4 text-sm text-muted">{formatDate(user.created_at)}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <button onClick={() => handleToggle(user)}
                        aria-label={user.is_active ? `Desactivar a ${user.email}` : `Activar a ${user.email}`}
                        title={user.is_active ? 'Desactivar' : 'Activar'}
                        className="p-1.5 rounded-lg hover:bg-surface-3 transition-colors">
                        {user.is_active ? <ShieldOff className="w-4 h-4 text-match-medio" /> : <Shield className="w-4 h-4 text-match-alto" />}
                      </button>
                      <button onClick={() => handleDelete(user.id)}
                        aria-label={`Borrar a ${user.email}`}
                        title="Borrar"
                        className="p-1.5 rounded-lg hover:bg-surface-3 transition-colors">
                        <Trash2 className="w-4 h-4 text-match-bajo" />
                      </button>
                    </div>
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
        ) : users.length === 0 ? (
          <p className="text-center text-sm text-sutil py-8">No hay usuarios.</p>
        ) : users.map(user => (
          <div key={user.id} className="bg-surface rounded-xl shadow-sm border border-borde p-4">
            <div className="flex items-start justify-between mb-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-texto truncate">{user.email}</p>
                <p className="text-xs text-muted mt-0.5">Last seen: {formatDate(user.last_seen)}</p>
              </div>
              <div className="flex gap-1.5 ml-2">
                <button onClick={() => handleToggle(user)}
                  aria-label={user.is_active ? `Desactivar a ${user.email}` : `Activar a ${user.email}`}
                  className="p-1.5 rounded-lg hover:bg-surface-3 transition-colors">
                  {user.is_active ? <ShieldOff className="w-4 h-4 text-match-medio" /> : <Shield className="w-4 h-4 text-match-alto" />}
                </button>
                <button onClick={() => handleDelete(user.id)}
                  aria-label={`Borrar a ${user.email}`}
                  className="p-1.5 rounded-lg hover:bg-surface-3 transition-colors">
                  <Trash2 className="w-4 h-4 text-match-bajo" />
                </button>
              </div>
            </div>
            <div className="flex gap-2">
              <span className={`text-xs px-2 py-1 rounded-full font-medium ${user.is_active ? 'bg-match-alto/15 text-match-alto' : 'bg-match-bajo/15 text-match-bajo'}`}>
                {user.is_active ? 'Activo' : 'Desactivado'}
              </span>
              <span className={`text-xs px-2 py-1 rounded-full font-medium ${user.is_admin ? 'bg-purple-100 text-purple-700' : 'bg-surface-3 text-texto-2'}`}>
                {user.is_admin ? 'Admin' : 'User'}
              </span>
            </div>
          </div>
        ))}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 p-0 sm:p-4">
          <div className="bg-surface rounded-t-2xl sm:rounded-xl shadow-xl w-full sm:max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b border-borde">
              <h2 className="font-semibold text-texto">Crear usuario</h2>
              <button onClick={() => setShowModal(false)}><X className="w-5 h-5 text-sutil" /></button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-texto-2 mb-1">Correo</label>
                <input type="email" value={form.email}
                  onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                  className="w-full px-3 py-2 bg-surface-2 border border-borde rounded-lg text-texto focus:outline-none focus:ring-2 focus:ring-acento text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-texto-2 mb-1">Contraseña</label>
                <div className="relative">
                  <input type={showPassword ? 'text' : 'password'} value={form.password}
                    onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
                    className="w-full px-3 py-2 bg-surface-2 border border-borde rounded-lg focus:outline-none focus:ring-2 focus:ring-acento text-sm pr-10" />
                  <button type="button" onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-sutil">
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <input type="checkbox" id="is_admin" checked={form.is_admin}
                  onChange={e => setForm(p => ({ ...p, is_admin: e.target.checked }))}
                  className="w-4 h-4 accent-acento" />
                <label htmlFor="is_admin" className="text-sm text-texto-2">Darle permisos de administrador</label>
              </div>
              {error && <p className="text-match-bajo text-sm">{error}</p>}
            </div>
            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-borde">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm text-muted">Cancelar</button>
              <button onClick={handleCreate} disabled={saving}
                className="px-4 py-2 bg-acento text-sobre-acento rounded-lg hover:bg-acento/90 transition-colors text-sm font-semibold disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento focus-visible:ring-offset-1">
                {saving ? 'Creando…' : 'Crear usuario'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}