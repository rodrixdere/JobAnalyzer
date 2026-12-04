// El anillo del rediseño: el arco dice cuánto es antes de que leas el número,
// así el match no depende solo del color.

type Tamano = 'sm' | 'md' | 'lg'

const MEDIDAS: Record<Tamano, { caja: number; grosor: number; texto: string }> = {
  sm: { caja: 40, grosor: 4, texto: 'text-[11px]' },
  md: { caja: 64, grosor: 6, texto: 'text-sm' },
  lg: { caja: 140, grosor: 10, texto: 'text-3xl' },
}

// Verde, amarillo y rojo puros, sin oscurecer. Los match-* no sirven acá:
// esos se usan como texto y por eso el amarillo va oscuro, o sea café.
function tono(score: number) {
  if (score >= 70) return 'var(--color-arco-alto)'
  if (score >= 40) return 'var(--color-arco-medio)'
  return 'var(--color-arco-bajo)'
}

export default function AnilloMatch({
  score,
  tamano = 'md',
  etiqueta,
}: {
  score: number
  tamano?: Tamano
  etiqueta?: string
}) {
  const { caja, grosor, texto } = MEDIDAS[tamano]
  const r = (caja - grosor) / 2
  const vuelta = 2 * Math.PI * r

  return (
    <div
      className="relative shrink-0"
      style={{ width: caja, height: caja }}
      role="img"
      aria-label={`${score}% de compatibilidad`}
    >
      <svg width={caja} height={caja} className="-rotate-90">
        <circle
          cx={caja / 2} cy={caja / 2} r={r}
          stroke="var(--color-surface-3)" strokeWidth={grosor} fill="none"
        />
        <circle
          cx={caja / 2} cy={caja / 2} r={r}
          stroke={tono(score)} strokeWidth={grosor} fill="none"
          strokeDasharray={vuelta}
          strokeDashoffset={vuelta * (1 - score / 100)}
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className={`font-bold text-texto ${texto}`}>{score}%</span>
        {etiqueta && <span className="text-xs text-muted mt-1">{etiqueta}</span>}
      </div>
    </div>
  )
}
