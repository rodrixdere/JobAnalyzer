import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, User, BarChart3, Table2, History,
  LogOut, ShieldCheck, Moon, Sun, Headphones,
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useTema } from '../hooks/useTema'
import { hayCopiloto } from '../lib/copiloto'

export default function Sidebar() {
  const navigate = useNavigate()
  const { is_admin } = useAuth()
  const { tema, alternar } = useTema()

  function handleLogout() {
    localStorage.removeItem('token')
    navigate('/login')
  }

  const navItems = [
    { to: '/', icon: LayoutDashboard, label: 'Inicio', corto: 'Inicio' },
    { to: '/profile', icon: User, label: 'Mi perfil', corto: 'Perfil' },
    { to: '/compatibility', icon: BarChart3, label: 'Analizar oferta', corto: 'Analizar' },
    { to: '/tracker', icon: Table2, label: 'Postulaciones', corto: 'Enviadas' },
    { to: '/historial', icon: History, label: 'Historial', corto: 'Historial' },
    ...(hayCopiloto ? [{ to: '/copiloto', icon: Headphones, label: 'Copiloto', corto: 'Copiloto' }] : []),
    ...(is_admin ? [{ to: '/admin', icon: ShieldCheck, label: 'Administración', corto: 'Admin' }] : []),
  ]

  const botonTema = (
    <button
      onClick={alternar}
      aria-label={tema === 'claro' ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro'}
      className="flex items-center gap-3 px-3 py-2.5 rounded-lg w-full text-sm text-sutil hover:text-texto hover:bg-surface-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento focus-visible:ring-offset-1"
    >
      {tema === 'claro' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
      {tema === 'claro' ? 'Tema oscuro' : 'Tema claro'}
    </button>
  )

  return (
    <>
      {/* Escritorio: barra lateral fija. Debajo de md desaparece y manda la de
          abajo, nunca las dos a la vez. */}
      <aside className="hidden md:flex fixed top-0 left-0 h-screen w-56 bg-surface border-r border-borde flex-col z-10">
        <div className="px-6 py-8 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-acento flex items-center justify-center">
            <BarChart3 className="w-4 h-4 text-sobre-acento" />
          </div>
          <span className="text-texto font-bold text-lg">JobAnalyzer</span>
        </div>

        <nav className="flex-1 px-3">
          {navItems.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg mb-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento focus-visible:ring-offset-1 ${
                  isActive
                    ? 'bg-acento-dim text-acento font-medium'
                    : 'text-muted hover:text-texto hover:bg-surface-3'
                }`
              }
            >
              <Icon className="w-4 h-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="px-3 pb-6 space-y-1">
          {botonTema}
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-3 py-2.5 rounded-lg w-full text-sm text-sutil hover:text-texto hover:bg-surface-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento focus-visible:ring-offset-1"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Teléfono: cabecera con la marca y el interruptor de tema. La navegación
          no vive acá, vive en las pestañas de abajo. */}
      <header className="md:hidden fixed top-0 inset-x-0 h-14 bg-surface border-b border-borde flex items-center justify-between px-4 z-20">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-acento flex items-center justify-center">
            <BarChart3 className="w-3.5 h-3.5 text-sobre-acento" />
          </div>
          <span className="text-texto font-bold">JobAnalyzer</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={alternar}
            aria-label={tema === 'claro' ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro'}
            className="p-2 rounded-lg text-muted hover:text-texto hover:bg-surface-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento"
          >
            {tema === 'claro' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
          </button>
          <button
            onClick={handleLogout}
            aria-label="Cerrar sesión"
            className="p-2 rounded-lg text-muted hover:text-texto hover:bg-surface-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Teléfono: pestañas al alcance del pulgar, con hueco para la barra de
          gestos de iOS. */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-surface border-t border-borde z-20 pb-[env(safe-area-inset-bottom)]">
        <div className="flex">
          {navItems.map(({ to, icon: Icon, corto }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex-1 flex flex-col items-center gap-1 py-2.5 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-acento ${
                  isActive ? 'text-acento font-medium' : 'text-muted'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`h-0.5 w-8 rounded-full ${isActive ? 'bg-acento' : 'bg-transparent'}`} />
                  <Icon className="w-5 h-5" />
                  {corto}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </>
  )
}
