// endurecer-app · 5.1 · Entrada da API para o utilityProcess do Electron (D9, D10).
// Avisa o main por `process.parentPort`: `{ tipo: 'pronta' }` ou `{ tipo: 'erro', mensagem }`.
// Em `{ tipo: 'parar' }`, encerra a API (jobs interrompidos, banco fechado) e sai com 0.
// Sem importar `electron`: a porta do pai e o `iniciar` são injetados (testável em node).

export interface PortaPai {
  postMessage(mensagem: unknown): void
  on(evento: 'message', ouvinte: (e: { data: unknown }) => void): void
}

export interface ApiIniciada {
  parar(): Promise<void>
}

export interface OpcoesEntrada {
  // Padrão: `process.exit`. Os testes injetam um falso.
  sair?: (codigo: number) => void
}

export type MensagemApi = { tipo: 'pronta' } | { tipo: 'erro'; mensagem: string }

function eh_pedido_de_parada(data: unknown): boolean {
  return typeof data === 'object' && data !== null && (data as { tipo?: unknown }).tipo === 'parar'
}

export async function executar_entrada(
  porta_pai: PortaPai,
  iniciar: () => Promise<ApiIniciada>,
  opcoes: OpcoesEntrada = {},
): Promise<void> {
  const sair = opcoes.sair ?? ((codigo: number) => process.exit(codigo))
  let api: ApiIniciada | null = null
  let parando = false

  // O ouvinte entra antes do boot: um `parar` durante ou após uma falha de boot também sai.
  porta_pai.on('message', (e) => {
    if (!eh_pedido_de_parada(e?.data) || parando) return
    parando = true
    const parar = api ? api.parar() : Promise.resolve()
    parar
      .catch((erro: unknown) => {
        console.error('[api] Falha ao parar a API:', erro)
      })
      .finally(() => sair(0))
  })

  try {
    api = await iniciar()
    porta_pai.postMessage({ tipo: 'pronta' } satisfies MensagemApi)
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : String(erro)
    porta_pai.postMessage({ tipo: 'erro', mensagem } satisfies MensagemApi)
  }
}

// Só roda de verdade dentro de um utilityProcess (onde `process.parentPort` existe).
// O `import` dinâmico evita carregar o servidor quando o módulo é importado nos testes.
const porta_real = (process as unknown as { parentPort?: PortaPai }).parentPort
if (porta_real) {
  void executar_entrada(porta_real, async () => {
    const { iniciar_servidor } = await import('../../backend/nucleo/servidor')
    return iniciar_servidor()
  })
}
