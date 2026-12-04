// El color de la banda va en el FONDO, y el número encima en color de texto.
// Ponerle al número el color de su banda lo vuelve ilegible: el amarillo puro
// sobre claro queda en 1.8:1, muy por debajo del mínimo.
export function pildoraMatch(score: number) {
  const base = 'px-1.5 py-0.5 rounded font-semibold text-texto'
  if (score >= 70) return `${base} bg-arco-alto/30`
  if (score >= 40) return `${base} bg-arco-medio/35`
  return `${base} bg-arco-bajo/25`
}

// Para el recuadro del icono en las tarjetas de Inicio: ahí el color puede ir
// fuerte porque no lleva texto encima.
export function tonoIcono(score: number) {
  if (score >= 70) return 'bg-arco-alto/20 text-arco-alto'
  if (score >= 40) return 'bg-arco-medio/25 text-arco-medio'
  return 'bg-arco-bajo/20 text-arco-bajo'
}
