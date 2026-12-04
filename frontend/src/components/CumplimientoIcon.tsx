import { Check, Minus, X } from 'lucide-react'
import type { RequirementStatus } from '../types'

// Forma distinta por estado, no solo color distinto: quien no distingue verde de
// rojo igual ve un tilde, una raya o una equis.
const ICONO = { met: Check, partial: Minus, missing: X }
const TONO = {
  met: 'bg-match-alto/15 text-match-alto',
  partial: 'bg-match-medio/15 text-match-medio',
  missing: 'bg-match-bajo/15 text-match-bajo',
}
const LABEL = { met: 'Cumplís', partial: 'A medias', missing: 'No cumplís' }

export default function CumplimientoIcon({ estado }: { estado: RequirementStatus }) {
  const Icon = ICONO[estado]
  return (
    <span
      className={`inline-flex items-center justify-center w-5 h-5 rounded-full shrink-0 ${TONO[estado]}`}
      role="img"
      aria-label={LABEL[estado]}
    >
      <Icon className="w-3 h-3" strokeWidth={3} />
    </span>
  )
}
