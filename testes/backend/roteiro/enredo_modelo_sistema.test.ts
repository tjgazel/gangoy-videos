// modelo-padrao · 2.3 · D2 · O enredo (gerar_enredo, gerar_plano, gerar_cenas_bloco) pede ao Ollama o modelo
// do sistema, não o do projeto; sem modelo gravado falha com a sugestão de D8 e nenhum pedido sai.
import { afterEach, describe, expect, it } from 'vitest'
import { gerar_cenas_bloco, gerar_enredo, gerar_plano } from '../../../backend/roteiro/enredo'
import { definir_config } from '../../../backend/nucleo/banco'
import { MSG_SEM_MODELO_IA, SUGESTAO_SEM_MODELO_IA } from '../../../compartilhado/contratos/modelo_ia'
import { banco_temporario, chat_fake, chat_fake_fases, episodios_fake, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { aprovar_pacotes_de_teste } from '../../apoio/pacote_aprovado'

let tmp: BancoTemporario
afterEach(() => tmp?.fechar())

function projeto_com_modelo_do_sistema(): string {
  tmp = banco_temporario()
  const id = projeto_de_teste(tmp.banco)
  definir_config(tmp.banco, 'ollama_modelo', 'modelo-do-sistema')
  return id
}

const sem_modelo = { mensagem: MSG_SEM_MODELO_IA, sugestao: SUGESTAO_SEM_MODELO_IA }

describe('enredo · modelo do sistema', () => {
  it('gerar_enredo pede o modelo do sistema', async () => {
    const id = projeto_com_modelo_do_sistema()
    const pedidos: string[] = []
    const base = chat_fake([{}, {}, {}, {}, {}])
    await gerar_enredo(tmp.banco, id, async (pedido, signal) => {
      pedidos.push(pedido.model)
      return base(pedido, signal)
    })
    expect(pedidos.length).toBeGreaterThan(0)
    expect(new Set(pedidos)).toEqual(new Set(['modelo-do-sistema']))
  })

  it('gerar_plano e gerar_cenas_bloco pedem o modelo do sistema', async () => {
    const id = projeto_com_modelo_do_sistema()
    const fake = chat_fake_fases({ episodios: episodios_fake(1) })
    await gerar_plano(tmp.banco, id, { chat: fake.chat })
    aprovar_pacotes_de_teste(tmp.banco, id)
    await gerar_cenas_bloco(tmp.banco, id, 1, 1, { chat: fake.chat })
    expect(fake.pedidos.length).toBeGreaterThanOrEqual(2)
    expect(new Set(fake.pedidos.map((p) => p.model))).toEqual(new Set(['modelo-do-sistema']))
  })

  it('sem modelo gravado: os três jobs falham com a sugestão e nenhum pedido sai', async () => {
    const id = projeto_com_modelo_do_sistema()
    const fake = chat_fake_fases({ episodios: episodios_fake(1) })
    await gerar_plano(tmp.banco, id, { chat: fake.chat })
    aprovar_pacotes_de_teste(tmp.banco, id)
    const antes = fake.pedidos.length
    definir_config(tmp.banco, 'ollama_modelo', '')
    await expect(gerar_enredo(tmp.banco, id, fake.chat)).rejects.toMatchObject(sem_modelo)
    await expect(gerar_plano(tmp.banco, id, { chat: fake.chat })).rejects.toMatchObject(sem_modelo)
    await expect(gerar_cenas_bloco(tmp.banco, id, 1, 1, { chat: fake.chat })).rejects.toMatchObject(sem_modelo)
    expect(fake.pedidos).toHaveLength(antes)
  })
})
