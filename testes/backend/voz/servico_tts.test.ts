// F3 · T-2 · Serviço de TTS. vozes-padrao · 3.1 · Só o VoxCPM2 (spec voz-tts — "Síntese da cena
// pelo VoxCPM2" e "Prefixo recusado"): `sintetizar` valida o id e repassa ao provedor ligado.
// Provedor falso: sem processo Python nem GPU.
import { afterEach, describe, expect, it } from 'vitest'
import { definir_provedor_voxcpm, sintetizar, type PedidoSintese } from '../../../backend/voz/servico_tts'
import type { PedidoVoxcpm, ProvedorVoxcpm, ResultadoVoxcpm } from '../../../backend/voz/provedor_voxcpm'

function provedor_falso(resultado: ResultadoVoxcpm | Error) {
  const pedidos: { pedido: PedidoVoxcpm; gpu: string }[] = []
  const provedor: ProvedorVoxcpm = {
    catalogo: async () => ({ nome: 'voxcpm', aviso_indisponivel: '', listar: async () => [] }),
    sintetizar: async (pedido, gpu) => {
      pedidos.push({ pedido, gpu })
      if (resultado instanceof Error) throw resultado
      return resultado
    },
  }
  return { provedor, pedidos }
}

const pedido = (voz: string): PedidoSintese => ({ texto: 'Olá, mundo.', voz, saida: 'C:/tmp/audio.wav' })

afterEach(() => definir_provedor_voxcpm(null))

describe('servico_tts · sintetizar', () => {
  it('repassa o id nativo, a GPU e a semente deslocada ao VoxCPM2', async () => {
    const { provedor, pedidos } = provedor_falso({ ok: true, caminho: 'C:/tmp/audio.wav', erro: null, sugestao: null })
    definir_provedor_voxcpm(provedor)
    const r = await sintetizar({ ...pedido('voxcpm/padrao-adulto_m1'), gpu: '1', deslocamento_semente: 1000 })
    expect(r.ok).toBe(true)
    expect(pedidos).toEqual([{ pedido: { texto: 'Olá, mundo.', id: 'padrao-adulto_m1', saida: 'C:/tmp/audio.wav', deslocamento_semente: 1000 }, gpu: '1' }])
  })

  it('Prefixo recusado: pf_dora e eleven/abc123 falham em pt-BR sem chamar o motor', async () => {
    const { provedor, pedidos } = provedor_falso({ ok: true, caminho: null, erro: null, sugestao: null })
    definir_provedor_voxcpm(provedor)
    const sem_prefixo = await sintetizar(pedido('pf_dora'))
    expect(sem_prefixo).toMatchObject({ ok: false, caminho: null, erro: 'Voz sem o prefixo voxcpm/: pf_dora' })
    expect(sem_prefixo.sugestao).toBeTruthy()
    const eleven = await sintetizar(pedido('eleven/abc123'))
    expect(eleven).toMatchObject({ ok: false, erro: 'Provedor de voz desconhecido: eleven' })
    expect(pedidos).toEqual([])
  })

  it('sem o VoxCPM2 ligado: falha com erro e sugestão em pt-BR', async () => {
    const r = await sintetizar(pedido('voxcpm/abc'))
    expect(r).toEqual({
      ok: false,
      caminho: null,
      erro: 'O VoxCPM2 não está instalado nesta máquina.',
      sugestao: 'Instale o VoxCPM2 no painel Ferramentas e tente de novo.',
    })
  })

  it('exceção do provedor vira ok: false (nunca lança)', async () => {
    const { provedor } = provedor_falso(new Error('GPU sem memória.'))
    definir_provedor_voxcpm(provedor)
    const r = await sintetizar(pedido('voxcpm/abc'))
    expect(r).toMatchObject({ ok: false, erro: 'GPU sem memória.' })
  })
})
