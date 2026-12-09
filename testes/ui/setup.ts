import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Sem `globals: true` o RTL não registra o cleanup sozinho; desmonta após cada teste.
afterEach(() => {
  cleanup()
})

// Polyfills que o Radix (Select, Tooltip, Sidebar, Dialog) precisa no happy-dom.
const alvo = globalThis as unknown as Record<string, unknown>

if (typeof alvo.ResizeObserver === 'undefined') {
  alvo.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
}

if (typeof alvo.matchMedia !== 'function') {
  alvo.matchMedia = (consulta: string) => ({
    matches: false,
    media: consulta,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })
}

// O tsconfig.node (que inclui este arquivo) não tem a lib DOM: acesso por globalThis.
const el = (alvo.Element as { prototype: Record<string, unknown> }).prototype
if (typeof el.hasPointerCapture !== 'function') el.hasPointerCapture = () => false
if (typeof el.setPointerCapture !== 'function') el.setPointerCapture = () => {}
if (typeof el.releasePointerCapture !== 'function') el.releasePointerCapture = () => {}
if (typeof el.scrollIntoView !== 'function') el.scrollIntoView = () => {}

if (typeof alvo.PointerEvent === 'undefined') {
  alvo.PointerEvent = class extends (alvo.MouseEvent as new (t: string) => object) {}
}
