import type { JobStatus } from '../types'

// Punto de color mas etiqueta, como en el rediseño. El punto es lo que se ve de
// reojo al recorrer una lista; el texto confirma, para no depender del color.
export const ESTADO_LABEL: Record<JobStatus, string> = {
  Inbox: 'Anotada',
  Applied: 'Enviada',
  Interview: 'Entrevista',
  Offered: 'Oferta',
  Accepted: 'Aceptada',
  Rejected: 'Rechazada',
}

const ESTADO_TONO: Record<JobStatus, string> = {
  Inbox: 'bg-revision/15 text-revision',
  Applied: 'bg-enviada/15 text-enviada',
  Interview: 'bg-entrevista/15 text-entrevista',
  Offered: 'bg-oferta/15 text-oferta',
  Accepted: 'bg-aceptada/15 text-aceptada',
  Rejected: 'bg-rechazada/15 text-rechazada',
}

export default function BadgeEstado({ estado }: { estado: JobStatus }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs px-2 py-0.5 rounded-full font-medium ${ESTADO_TONO[estado]}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
      {ESTADO_LABEL[estado]}
    </span>
  )
}
