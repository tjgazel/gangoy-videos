// Ponto de entrada do renderer React (change frontend-react, D4). A classe `claro` no <html> fica com o store de tema (3.1).
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

// Fontes locais (sem CDN).
import '@fontsource-variable/inter'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/bebas-neue/400.css'
import '@fontsource/oswald/400.css'
import '@fontsource/playfair-display/400.css'
import '@fontsource/cinzel/400.css'

import './estilos/tema.css'
import { RouterProvider } from 'react-router'
import { router } from './router'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
