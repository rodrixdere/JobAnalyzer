import { useEffect, useState } from 'react'

export type Tema = 'claro' | 'oscuro'

const CLAVE = 'tema'

function temaGuardado(): Tema {
  // Claro por defecto a propósito: el oscuro se elige, no se hereda del sistema.
  return localStorage.getItem(CLAVE) === 'oscuro' ? 'oscuro' : 'claro'
}

export function useTema() {
  const [tema, setTema] = useState<Tema>(temaGuardado)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', tema === 'oscuro')
    localStorage.setItem(CLAVE, tema)
  }, [tema])

  return {
    tema,
    alternar: () => setTema(t => (t === 'claro' ? 'oscuro' : 'claro')),
  }
}
