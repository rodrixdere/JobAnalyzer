import { useEffect, useState } from 'react'
import { KeyRound, Trash2 } from 'lucide-react'
import { groqKeyApi, type GroqKeyEstado } from '../services/api'

// Cada usuario analiza con su propia key de Groq: el cupo que gasta es el suyo.
export default function GroqKey() {
  const [estado, setEstado] = useState<GroqKeyEstado | null>(null)
  const [key, setKey] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    groqKeyApi.get().then(setEstado).catch(() => setEstado({ configurada: false, final: null }))
  }, [])

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setGuardando(true)
    setError(null)
    try {
      setEstado(await groqKeyApi.save(key))
      setKey('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la key')
    } finally {
      setGuardando(false)
    }
  }

  async function borrar() {
    setError(null)
    try {
      setEstado(await groqKeyApi.remove())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo borrar la key')
    }
  }

  return (
    <div className="bg-surface p-5 rounded-xl shadow-sm border border-borde mb-4">
      <h2 className="font-semibold text-texto mb-1">Tu API key de Groq</h2>
      <p className="text-sm text-muted mb-4">
        Leer el CV y analizar ofertas usa Groq con tu propia key. Es gratis: creala en{' '}
        <a
          href="https://console.groq.com/keys"
          target="_blank"
          rel="noreferrer"
          className="text-acento underline underline-offset-2 hover:text-acento/80"
        >
          console.groq.com/keys
        </a>{' '}
        y pegala acá. Se guarda cifrada y no se vuelve a mostrar.
      </p>

      {estado?.configurada ? (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-surface-2 rounded-lg mb-4">
          <p className="flex items-center gap-2 text-sm text-texto">
            <KeyRound className="w-4 h-4 text-match-alto" />
            Key cargada, termina en <span className="font-mono">{estado.final}</span>
          </p>
          <button
            onClick={borrar}
            className="inline-flex items-center gap-1.5 text-sm text-sutil hover:text-match-bajo transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento rounded"
          >
            <Trash2 className="w-4 h-4" />
            Borrar
          </button>
        </div>
      ) : null}

      <form onSubmit={guardar} className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[220px]">
          <label htmlFor="groq-key" className="block text-xs font-medium text-texto-2 mb-1">
            {estado?.configurada ? 'Reemplazarla por otra' : 'API key'}
          </label>
          <input
            id="groq-key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={key}
            onChange={e => setKey(e.target.value)}
            placeholder="gsk_…"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'groq-key-error' : undefined}
            className="w-full px-3 py-2 bg-surface-2 border border-borde rounded-lg text-texto font-mono focus:outline-none focus:ring-2 focus:ring-acento text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={guardando || !key.trim()}
          className="px-5 py-2.5 bg-acento text-sobre-acento rounded-lg hover:bg-acento/90 transition-colors text-sm font-semibold disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento focus-visible:ring-offset-1"
        >
          {guardando ? 'Verificando…' : 'Guardar key'}
        </button>
      </form>
      {error && (
        <p id="groq-key-error" role="alert" className="text-sm text-match-bajo mt-2">
          {error}
        </p>
      )}
    </div>
  )
}
