// Preparação do ambiente happy-dom para os testes de componente: o Vuetify
// usa ResizeObserver e matchMedia, que o happy-dom não fornece por completo.
class ResizeObserverFalso {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

// O tsconfig.node não tem a lib DOM, então o global é tratado como objeto solto.
const alvo = globalThis as unknown as Record<string, unknown>

if (typeof alvo.ResizeObserver === 'undefined') {
  alvo.ResizeObserver = ResizeObserverFalso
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

// O v-dialog/v-overlay lê visualViewport (ausente no happy-dom).
if (typeof alvo.visualViewport === 'undefined') {
  alvo.visualViewport = {
    width: 1024,
    height: 768,
    scale: 1,
    offsetLeft: 0,
    offsetTop: 0,
    addEventListener: () => {},
    removeEventListener: () => {},
  }
}
