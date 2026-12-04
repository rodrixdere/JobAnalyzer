import { lazy } from 'react'

// El copiloto de entrevistas es local y no está en el repo. Con glob, si sus
// páginas no existen el build no falla: la app arranca sin esa sección.
const paginas = import.meta.glob<{ default: React.ComponentType }>('../pages/Copiloto*.tsx')

function pagina(nombre: string) {
  const cargar = paginas[`../pages/${nombre}.tsx`]
  return cargar ? lazy(cargar) : null
}

export const Copiloto = pagina('Copiloto')
export const CopilotoVivo = pagina('CopilotoVivo')
export const hayCopiloto = Copiloto !== null
