// projetos-e-cast · 3.3 · O modelo decide quantas cenas; gravação transacional com teto e duração (D-1 a D-3).
import { afterEach, describe, expect, it } from 'vitest'
import { definir_config } from '../../../backend/nucleo/banco'
import { gerar_enredo, listar_cenas } from '../../../backend/roteiro/enredo'
import { obter_projeto } from '../../../backend/projetos/projetos'
import { audio_exigido } from '../../../backend/montagem/montagem'
import { banco_temporario, chat_fake, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'

let tmp: BancoTemporario
afterEach(() => tmp?.fechar())

describe('enredo_estrutura', () => {
  it('7 cenas num projeto com num_cenas 5: grava 7, ordem 1..7, durações do fake e num_cenas = 7', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco, 5)
    const duracoes = [3, 4, 5, 6, 3, 4, 5]
    const chat = chat_fake(duracoes.map((duracao_s, i) => ({ duracao_s, prompt_visual: `shot ${i + 1}` })))
    const r = await gerar_enredo(tmp.banco, id, chat)
    expect(r.cenas).toHaveLength(7)
    const gravadas = listar_cenas(tmp.banco, id)
    expect(gravadas.map((c) => c.ordem)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(gravadas.map((c) => c.duracao_s)).toEqual(duracoes)
    expect(gravadas[0].prompt_visual).toBe('shot 1')
    expect(obter_projeto(tmp.banco, id)!.num_cenas).toBe(7)
  })

  it('cena só visual (texto_fala vazio) é aceita, gravada com fala vazia e sai em silêncio', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const chat = chat_fake([{ duracao_s: 4 }, { duracao_s: 3, texto_fala: '' }, { duracao_s: 5, texto_fala: '   ' }])
    const r = await gerar_enredo(tmp.banco, id, chat)
    expect(r.cenas).toHaveLength(3)
    const gravadas = listar_cenas(tmp.banco, id)
    expect(gravadas[0].texto_fala).toBe('Fala 1.')
    // '' e não null: a voz e a montagem usam `texto_fala ?? descricao`, e '' mantém a cena em silêncio.
    expect(gravadas[1].texto_fala).toBe('')
    expect(gravadas[2].texto_fala).toBe('')
    expect(audio_exigido(gravadas[1])).toBe(false)
  })

  it('tempo esgotado no Ollama vira mensagem em pt-BR (sem texto técnico em inglês)', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const chat = async () => {
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError')
    }
    const erro = (await gerar_enredo(tmp.banco, id, chat).then(() => null, (e: unknown) => e)) as { message: string; sugestao?: string }
    expect(erro.message).toBe('O Ollama não respondeu dentro de 5 minutos.')
    expect(erro.message).not.toMatch(/aborted|timeout/i)
    expect(erro.sugestao).toMatch(/modelo menor|de novo/)
  })

  it('pede saída estruturada ao Ollama (format json) e aceita resposta em bloco ```json', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    let pedido_recebido: Record<string, unknown> = {}
    const base = chat_fake([{ duracao_s: 4 }, { duracao_s: 5 }])
    const chat = async (pedido: unknown) => {
      pedido_recebido = pedido as Record<string, unknown>
      const r = (await base(pedido as never)) as { message: { role: string; content: string } }
      return { message: { ...r.message, content: '```json\n' + r.message.content + '\n```' } }
    }
    const r = await gerar_enredo(tmp.banco, id, chat as never)
    expect(r.cenas).toHaveLength(2)
    expect(pedido_recebido.format).toBe('json')
  })

  it('fala com prefixo "Nome:" e aspas é limpa e o falante vem do prefixo', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const chat = chat_fake(
      [
        { texto_fala: "Lia: 'O avô Tomé, vamos ver a luz?'", falante: 'Lia' },
        { texto_fala: 'Tomé: "A luz apagou!" - Baixinho', falante: 'narrador' },
        { texto_fala: '"Era uma noite escura."', falante: 'narrador' },
      ],
      [
        { nome: 'Lia', descricao_visual: 'menina', genero: 'feminino' },
        { nome: 'Tomé', descricao_visual: 'avô', genero: 'masculino' },
      ],
    )
    await gerar_enredo(tmp.banco, id, chat)
    const gravadas = listar_cenas(tmp.banco, id)
    expect(gravadas[0]).toMatchObject({ texto_fala: 'O avô Tomé, vamos ver a luz?', falante: 'Lia' })
    expect(gravadas[1]).toMatchObject({ texto_fala: 'A luz apagou!', falante: 'Tomé' })
    expect(gravadas[2]).toMatchObject({ texto_fala: 'Era uma noite escura.', falante: 'narrador' })
  })

  it('ignora o "ordem" do modelo: a ordem é a posição no array', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const chat = async () => ({
      message: {
        content: JSON.stringify({
          ok: true,
          enredo: 'x',
          cenas: [
            { ordem: 9, descricao: 'a', texto_fala: 'f', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 3 },
            { ordem: 9, descricao: 'b', texto_fala: 'f', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 4 },
          ],
        }),
      },
    })
    await gerar_enredo(tmp.banco, id, chat)
    expect(listar_cenas(tmp.banco, id).map((c) => [c.ordem, c.descricao])).toEqual([[1, 'a'], [2, 'b']])
  })

  it('teto 4 com 5 cenas: erro citando "4" e as cenas antigas continuam', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    await gerar_enredo(tmp.banco, id, chat_fake([{}, {}]))
    definir_config(tmp.banco, 'enredo_max_cenas', '4')
    await expect(gerar_enredo(tmp.banco, id, chat_fake([{}, {}, {}, {}, {}]))).rejects.toThrow(/4/)
    expect(listar_cenas(tmp.banco, id)).toHaveLength(2)
    expect(obter_projeto(tmp.banco, id)!.num_cenas).toBe(2)
  })

  it('erro no meio da gravação faz ROLLBACK (cenas, enredo e num_cenas intactos)', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    await gerar_enredo(tmp.banco, id, chat_fake([{}, {}]))
    const antes = listar_cenas(tmp.banco, id).map((c) => c.id)
    tmp.banco.exec(
      "CREATE TRIGGER falha_cena3 BEFORE INSERT ON cenas WHEN NEW.ordem = 3 BEGIN SELECT RAISE(ABORT, 'falha forçada'); END",
    )
    await expect(gerar_enredo(tmp.banco, id, chat_fake([{}, {}, {}, {}]))).rejects.toThrow()
    expect(listar_cenas(tmp.banco, id).map((c) => c.id)).toEqual(antes)
    expect(obter_projeto(tmp.banco, id)!.num_cenas).toBe(2)
    expect(obter_projeto(tmp.banco, id)!.enredo).toBe('Enredo de teste.')
  })

  it('regerar substitui as cenas', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    await gerar_enredo(tmp.banco, id, chat_fake([{}, {}, {}]))
    await gerar_enredo(tmp.banco, id, chat_fake([{ descricao: 'única' }]))
    expect(listar_cenas(tmp.banco, id).map((c) => c.descricao)).toEqual(['única'])
  })
})
