import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { cvsApi } from '../services/api'
import type { CvListItem } from '../types'

type Props = {
  valor: string | null
  onChange: (cvId: string | null) => void
  disabled?: boolean
  etiqueta?: string
}

// Con que CV se corre el analisis. El perfil siempre esta y es el valor nulo;
// debajo van las versiones guardadas en Mi perfil.
export default function SelectorCv({ valor, onChange, disabled, etiqueta = 'Analizar con' }: Props) {
  const [cvs, setCvs] = useState<CvListItem[]>([])

  useEffect(() => {
    cvsApi.list().then(setCvs).catch(() => setCvs([]))
  }, [])

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor="selector-cv" className="text-sm text-texto-2">{etiqueta}</label>
      <select
        id="selector-cv"
        value={valor ?? ''}
        disabled={disabled}
        onChange={e => onChange(e.target.value || null)}
        className="px-3 py-2 bg-surface-2 border border-borde rounded-lg text-sm text-texto focus:outline-none focus:ring-2 focus:ring-acento disabled:opacity-50"
      >
        <option value="">Mi perfil (CV base)</option>
        {cvs.map(cv => (
          <option key={cv.id} value={cv.id}>{cv.name}</option>
        ))}
      </select>
      {cvs.length === 0 && (
        <Link to="/profile" className="text-xs text-acento hover:underline">
          Guardá otra versión del CV
        </Link>
      )}
    </div>
  )
}
