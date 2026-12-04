import { Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Sidebar from './components/Sidebar'
import Dashboard from './pages/Dashboard'
import MyProfile from './pages/MyProfile'
import JobCompatibility from './pages/JobCompatibility'
import JobTracker from './pages/JobTracker'
import Historial from './pages/Historial'
import HistorialDetalle from './pages/HistorialDetalle'
import Login from './pages/Login'
import AdminPanel from './pages/AdminPanel'
import { Copiloto, CopilotoVivo } from './lib/copiloto'

function PrivateLayout({ children }: { children: React.ReactNode }) {
  const token = localStorage.getItem('token')
  if (!token) return <Navigate to="/login" replace />
  return (
    <div className="min-h-screen bg-bg">
      <Sidebar />
      <main className="md:ml-56 pt-16 md:pt-0 px-4 md:px-8 py-4 md:py-8 pb-24 md:pb-8">
        {children}
      </main>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/login" element={<Login />} />
          {/* Fuera del layout privado a proposito: se abre con el token del
              link, sin sidebar y sin login, en medio de una entrevista. */}
          {CopilotoVivo && <Route path="/copilot/:sessionId" element={<CopilotoVivo />} />}
          <Route path="/" element={<PrivateLayout><Dashboard /></PrivateLayout>} />
          <Route path="/profile" element={<PrivateLayout><MyProfile /></PrivateLayout>} />
          <Route path="/compatibility" element={<PrivateLayout><JobCompatibility /></PrivateLayout>} />
          <Route path="/tracker" element={<PrivateLayout><JobTracker /></PrivateLayout>} />
          <Route path="/historial" element={<PrivateLayout><Historial /></PrivateLayout>} />
          <Route path="/historial/:id" element={<PrivateLayout><HistorialDetalle /></PrivateLayout>} />
          {Copiloto && <Route path="/copiloto" element={<PrivateLayout><Copiloto /></PrivateLayout>} />}
          <Route path="/admin" element={<PrivateLayout><AdminPanel /></PrivateLayout>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}