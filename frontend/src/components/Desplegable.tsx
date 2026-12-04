import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'

// La lista de un <select> nativo la dibuja el sistema operativo: no se le puede
// tocar ni el color ni la esquina ni el resaltado azul. Por eso este reemplazo.
// Va en un portal porque la tabla de postulaciones tiene overflow y le cortaba
// la lista a las filas de abajo.

export type Opcion<T extends string> = {
  valor: T
  etiqueta: string
  /** Clases del punto de color, para los estados de postulación. */
  punto?: string
}

type Props<T extends string> = {
  valor: T
  opciones: Opcion<T>[]
  onCambio: (valor: T) => void
  /** Texto cuando el valor está vacío. */
  marcador?: string
  /** Clases del botón. La píldora de la tabla trae las suyas. */
  clases?: string
  ariaLabel?: string
}

export default function Desplegable<T extends string>({
  valor, opciones, onCambio, marcador, clases, ariaLabel,
}: Props<T>) {
  const [abierto, setAbierto] = useState(false)
  const [resaltado, setResaltado] = useState(0)
  const [caja, setCaja] = useState<DOMRect | null>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const lista = useRef<HTMLUListElement>(null)

  const elegida = opciones.find(o => o.valor === valor)

  useLayoutEffect(() => {
    if (abierto && boton.current) {
      setCaja(boton.current.getBoundingClientRect())
      setResaltado(Math.max(0, opciones.findIndex(o => o.valor === valor)))
    }
  }, [abierto, valor, opciones])

  useEffect(() => {
    if (!abierto) return

    function fuera(e: MouseEvent) {
      const t = e.target as Node
      if (!boton.current?.contains(t) && !lista.current?.contains(t)) cerrar()
    }
    // Al hacer scroll la lista quedaría flotando lejos del botón: se cierra.
    function alScroll() { cerrar() }

    document.addEventListener('mousedown', fuera)
    window.addEventListener('scroll', alScroll, true)
    window.addEventListener('resize', alScroll)
    return () => {
      document.removeEventListener('mousedown', fuera)
      window.removeEventListener('scroll', alScroll, true)
      window.removeEventListener('resize', alScroll)
    }
  }, [abierto])

  function cerrar() {
    setAbierto(false)
    boton.current?.focus()
  }

  function elegir(i: number) {
    onCambio(opciones[i].valor)
    setAbierto(false)
    boton.current?.focus()
  }

  function teclas(e: React.KeyboardEvent) {
    if (!abierto) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault()
        setAbierto(true)
      }
      return
    }
    if (e.key === 'Escape') { e.preventDefault(); cerrar() }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setResaltado(i => (i + 1) % opciones.length) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setResaltado(i => (i - 1 + opciones.length) % opciones.length) }
    else if (e.key === 'Home') { e.preventDefault(); setResaltado(0) }
    else if (e.key === 'End') { e.preventDefault(); setResaltado(opciones.length - 1) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); elegir(resaltado) }
    else if (e.key === 'Tab') cerrar()
  }

  return (
    <>
      <button
        ref={boton}
        type="button"
        onClick={() => setAbierto(v => !v)}
        onKeyDown={teclas}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-label={ariaLabel}
        className={clases ?? 'w-full flex items-center justify-between gap-2 px-3 py-2 bg-surface-2 border border-borde rounded-lg text-texto text-sm text-left transition-colors hover:border-sutil focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acento'}
      >
        <span className={`truncate flex items-center gap-1.5 ${!elegida && marcador ? 'text-muted' : ''}`}>
          {elegida?.punto && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${elegida.punto}`} />}
          {elegida?.etiqueta ?? marcador}
        </span>
        <ChevronDown className={`w-4 h-4 shrink-0 opacity-60 transition-transform ${abierto ? 'rotate-180' : ''}`} />
      </button>

      {abierto && caja && createPortal(
        <ul
          ref={lista}
          role="listbox"
          tabIndex={-1}
          style={{
            position: 'fixed',
            top: caja.bottom + 6,
            left: caja.left,
            minWidth: Math.max(caja.width, 160),
          }}
          className="z-50 max-h-80 overflow-auto bg-surface border border-borde rounded-lg shadow-lg py-1"
        >
          {opciones.map((o, i) => (
            <li
              key={o.valor}
              role="option"
              aria-selected={o.valor === valor}
              onMouseEnter={() => setResaltado(i)}
              onClick={() => elegir(i)}
              className={`flex items-center gap-2 px-3 py-2 text-sm cursor-pointer ${
                i === resaltado ? 'bg-surface-3' : ''
              } ${o.valor === valor ? 'text-texto font-medium' : 'text-texto-2'}`}
            >
              {o.punto && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${o.punto}`} />}
              <span className="flex-1 truncate">{o.etiqueta}</span>
              {o.valor === valor && <Check className="w-3.5 h-3.5 text-acento shrink-0" />}
            </li>
          ))}
        </ul>,
        document.body,
      )}
    </>
  )
}
