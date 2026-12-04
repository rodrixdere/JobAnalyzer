import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'

// Lo primero que ve alguien sin datos cargados. Dice que falta y cual es el
// siguiente paso, en vez de una linea gris que solo informa el vacio.
export default function EstadoVacio({
  icono: Icon,
  titulo,
  detalle,
  accion,
}: {
  icono: LucideIcon
  titulo: string
  detalle: string
  accion?: { texto: string; a: string }
}) {
  return (
    <div className="flex flex-col items-center text-center py-10 px-6">
      <div className="w-12 h-12 rounded-xl bg-surface-3 text-muted flex items-center justify-center mb-3">
        <Icon className="w-6 h-6" />
      </div>
      <p className="text-sm font-medium text-texto">{titulo}</p>
      <p className="text-sm text-muted mt-1 max-w-sm">{detalle}</p>
      {accion && (
        <Link
          to={accion.a}
          className="mt-4 px-4 py-2 bg-acento text-sobre-acento rounded-lg text-sm font-semibold transition-colors hover:bg-acento/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento focus-visible:ring-offset-2"
        >
          {accion.texto}
        </Link>
      )}
    </div>
  )
}
