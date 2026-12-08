// migrar-workspace · 4.1 (D7) · Decisão de reinício da API pelo código 75 (sem rodar processos).
'use strict'

const CODIGO_REINICIO_API = 75
const INTERVALO_MIN_REINICIO_MS = 2000

// Reinicia só com o código 75 e no máximo uma vez a cada 2 s.
function deve_reiniciar(codigo, ultimo_reinicio_ms, agora_ms) {
  if (codigo !== CODIGO_REINICIO_API) return false
  return ultimo_reinicio_ms == null || agora_ms - ultimo_reinicio_ms >= INTERVALO_MIN_REINICIO_MS
}

module.exports = { CODIGO_REINICIO_API, INTERVALO_MIN_REINICIO_MS, deve_reiniciar }
