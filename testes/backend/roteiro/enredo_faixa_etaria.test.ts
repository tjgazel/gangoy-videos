// vozes-por-idade · 1.5 · Faixa etária pedida ao modelo e gravada no elenco do enredo.
// vozes-padrao · 2.2 · Elenco automático só com vozes do VoxCPM2 lidas do banco (vozes_locais).
// Banco temporário real e Ollama fake de duas fases (nunca o Ollama real).
import { afterEach, describe, expect, it } from 'vitest'
import { gerar_cenas_bloco, gerar_plano } from '../../../backend/roteiro/enredo'
import { listar_personagens } from '../../../backend/personagens/personagens'
import type { FuncaoChatOllama } from '../../../backend/roteiro/enredo'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import { VOZES_PADRAO, id_voz_padrao } from '../../../compartilhado/contratos/vozes_padrao'
import { banco_temporario, episodios_fake, projeto_de_teste, semear_vozes, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { aprovar_pacotes_de_teste } from '../../apoio/pacote_aprovado'

// As vozes padrão (lista real de 52), como o boot as semeia no workspace.
function semear_padrao(banco: BancoTemporario['banco']): void {
  semear_vozes(banco, VOZES_PADRAO.map((v) => ({ id: id_voz_padrao(v.chave), genero: v.genero, faixa_etaria: v.faixa_etaria })))
}

let tmp: BancoTemporario
afterEach(() => {
  tmp?.fechar()
  tmp = undefined as unknown as BancoTemporario
})

function chat_duas_fases(personagens_plano: unknown[]) {
  const pedidos: PedidoChatOllama[] = []
  const chat: FuncaoChatOllama = async (pedido) => {
    pedidos.push(pedido)
    const corpo = pedidos.length === 1
      ? { ok: true, enredo: 'Enredo.', personagens: personagens_plano, episodios: episodios_fake(1) }
      : { ok: true, cenas: [{ ordem: 1, descricao: 'C1', texto_fala: 'Oi.', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 5 }] }
    return { message: { role: 'assistant', content: JSON.stringify(corpo) } }
  }
  return { chat, pedidos }
}
const conteudo = (p: PedidoChatOllama) => p.messages.map((m) => m.content).join('\n')
const ficha = (nome: string, extra: Record<string, unknown>) =>
  ({ nome, descricao_visual: `${nome} visual`, genero: 'masculino', ...extra })

describe('enredo_faixa_etaria', () => {
  it('Faixa etária pedida e gravada', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    semear_padrao(tmp.banco)
    const fake = chat_duas_fases([ficha('Léo', { faixa_etaria: 'crianca' })])
    const deps = { chat: fake.chat }
    await gerar_plano(tmp.banco, id, deps)
    aprovar_pacotes_de_teste(tmp.banco, id)
    await gerar_cenas_bloco(tmp.banco, id, 1, 1, deps)
    expect(conteudo(fake.pedidos[0])).toContain('faixa_etaria')
    expect(conteudo(fake.pedidos[1])).toContain('faixa_etaria')
    expect(listar_personagens(tmp.banco, id).find((p) => p.nome === 'Léo')!.faixa_etaria).toBe('crianca')
  })

  it('Criança do enredo com voz infantil', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    semear_padrao(tmp.banco)
    const fake = chat_duas_fases([ficha('Léo', { faixa_etaria: 'crianca' })])
    await gerar_plano(tmp.banco, id, { chat: fake.chat })
    aprovar_pacotes_de_teste(tmp.banco, id)
    expect(listar_personagens(tmp.banco, id).find((p) => p.nome === 'Léo')!.voz).toMatch(/^voxcpm\/padrao-crianca_m\d$/)
  })

  it('Adulto do enredo continua com a voz adulta e faixa desconhecida vira nula', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    semear_padrao(tmp.banco)
    const fake = chat_duas_fases([ficha('Rui', { faixa_etaria: 'adulto' }), ficha('Ivo', { faixa_etaria: 'jovem' })])
    await gerar_plano(tmp.banco, id, { chat: fake.chat })
    aprovar_pacotes_de_teste(tmp.banco, id)
    const todos = listar_personagens(tmp.banco, id)
    expect(todos.find((p) => p.nome === 'Rui')!.voz).toBe('voxcpm/padrao-adulto_m1')
    expect(todos.find((p) => p.nome === 'Rui')!.faixa_etaria).toBe('adulto')
    expect(todos.find((p) => p.nome === 'Ivo')!.faixa_etaria).toBeNull()
  })

  it('Voz do usuário entra no rodízio: a avó "Dita" recebe a única voz, feminina e idosa', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    semear_vozes(tmp.banco, [{ id: 'voz_da_avo', genero: 'feminino', faixa_etaria: 'idoso' }])
    const fake = chat_duas_fases([{ nome: 'Dita', descricao_visual: 'avó de óculos', genero: 'feminino', faixa_etaria: 'idoso' }])
    await gerar_plano(tmp.banco, id, { chat: fake.chat })
    aprovar_pacotes_de_teste(tmp.banco, id)
    expect(listar_personagens(tmp.banco, id).find((p) => p.nome === 'Dita')!.voz).toBe('voxcpm/voz_da_avo')
  })

  it('Três homens adultos recebem m1, m2 e m3 (a lista padrão ampliada)', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    semear_padrao(tmp.banco)
    const fake = chat_duas_fases([
      ficha('Rui', { faixa_etaria: 'adulto' }),
      ficha('Ivo', { faixa_etaria: 'adulto' }),
      ficha('Zeca', { faixa_etaria: 'adulto' }),
    ])
    await gerar_plano(tmp.banco, id, { chat: fake.chat })
    aprovar_pacotes_de_teste(tmp.banco, id)
    const todos = listar_personagens(tmp.banco, id)
    expect(todos.find((p) => p.nome === 'Rui')!.voz).toBe('voxcpm/padrao-adulto_m1')
    expect(todos.find((p) => p.nome === 'Ivo')!.voz).toBe('voxcpm/padrao-adulto_m2')
    expect(todos.find((p) => p.nome === 'Zeca')!.voz).toBe('voxcpm/padrao-adulto_m3')
  })

  it('Quando as vozes da combinação esgotam, o terceiro reaproveita a menos usada em vez de ficar sem voz', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    semear_vozes(tmp.banco, [
      { id: 'padrao-adulto_m1', genero: 'masculino', faixa_etaria: 'adulto' },
      { id: 'padrao-adulto_m2', genero: 'masculino', faixa_etaria: 'adulto' },
    ])
    const fake = chat_duas_fases([
      ficha('Rui', { faixa_etaria: 'adulto' }),
      ficha('Ivo', { faixa_etaria: 'adulto' }),
      ficha('Zeca', { faixa_etaria: 'adulto' }),
    ])
    await gerar_plano(tmp.banco, id, { chat: fake.chat })
    aprovar_pacotes_de_teste(tmp.banco, id)
    const todos = listar_personagens(tmp.banco, id)
    expect(todos.find((p) => p.nome === 'Rui')!.voz).toBe('voxcpm/padrao-adulto_m1')
    expect(todos.find((p) => p.nome === 'Ivo')!.voz).toBe('voxcpm/padrao-adulto_m2')
    // Empate em um uso cada: a primeira da lista é reaproveitada.
    expect(todos.find((p) => p.nome === 'Zeca')!.voz).toBe('voxcpm/padrao-adulto_m1')
  })

  it('Voz já usada por um personagem do projeto não é dada a um novo', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    semear_padrao(tmp.banco)
    await gerar_plano(tmp.banco, id, { chat: chat_duas_fases([ficha('Rui', { faixa_etaria: 'adulto' })]).chat })
    aprovar_pacotes_de_teste(tmp.banco, id)
    tmp.banco.prepare('DELETE FROM cenas WHERE projeto_id = ?').run(id)
    await gerar_plano(tmp.banco, id, { chat: chat_duas_fases([ficha('Rui', { faixa_etaria: 'adulto' }), ficha('Ivo', { faixa_etaria: 'adulto' })]).chat })
    aprovar_pacotes_de_teste(tmp.banco, id)
    const todos = listar_personagens(tmp.banco, id)
    expect(todos.find((p) => p.nome === 'Rui')!.voz).toBe('voxcpm/padrao-adulto_m1')
    expect(todos.find((p) => p.nome === 'Ivo')!.voz).toBe('voxcpm/padrao-adulto_m2')
  })

  it('Banco de vozes vazio: o personagem é criado sem voz', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const fake = chat_duas_fases([ficha('Rui', { faixa_etaria: 'adulto' })])
    await gerar_plano(tmp.banco, id, { chat: fake.chat })
    aprovar_pacotes_de_teste(tmp.banco, id)
    expect(listar_personagens(tmp.banco, id).find((p) => p.nome === 'Rui')!.voz).toBeNull()
  })
})
