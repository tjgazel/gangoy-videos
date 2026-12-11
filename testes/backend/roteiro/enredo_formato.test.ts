// formatos · 3.2 (D6/D7) · O bloco "Formato da série", o idioma/público do canal e o papel "roteirista de vídeos"
// chegam aos prompts do plano, do lote de documento, do bloco e do replanejamento.
import { afterEach, describe, expect, it } from 'vitest'
import { criar_canal } from '../../../backend/canais/canais'
import { gerar_cenas_bloco, gerar_plano, montar_prompt_lote_documento, montar_prompt_plano } from '../../../backend/roteiro/enredo'
import { montar_prompt_replano } from '../../../backend/roteiro/replanejar_plano'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import { banco_temporario, chat_fake_fases, episodios_fake, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { aprovar_pacotes_de_teste } from '../../apoio/pacote_aprovado'
import { dados_formato_padrao_teste, formato_da_serie_teste, origem_campos_padrao_teste } from '../../apoio/formato_padrao'

let tmp: BancoTemporario
let aberto = false
afterEach(() => { if (aberto) tmp.fechar(); aberto = false })

const texto = (p: PedidoChatOllama): string => p.messages.map((m) => m.content).join('\n')

function preparar(canal: { idioma: 'pt' | 'en'; publico: string; feito_para_criancas: boolean }): string {
  tmp = banco_temporario()
  aberto = true
  const canal_id = criar_canal(tmp.banco, { nome: 'Canal do formato', ...canal }).id
  const id = projeto_de_teste(tmp.banco, 5, canal_id)
  const dados = dados_formato_padrao_teste()
  dados.forma.gancho = 'GANCHO-fato chocante'
  dados.forma.fechamento = 'FECHO-convite final'
  dados.tom = 'TOM-sério'
  dados.corpo = { tipo: 'lista', orientacao: 'ORIENTA-itens numerados' }
  tmp.banco.prepare('UPDATE projetos SET formato = ? WHERE id = ?')
    .run(JSON.stringify({ dados, origem_campos: origem_campos_padrao_teste() }), id)
  return id
}

describe('enredo · formato, canal e papel nos prompts', () => {
  it('o prompt do plano leva forma inteira, corpo, idioma, público e o papel de vídeos', async () => {
    const id = preparar({ idioma: 'en', publico: 'crianças de 6 a 9 anos', feito_para_criancas: true })
    const fake = chat_fake_fases({ episodios: episodios_fake(2) })
    await gerar_plano(tmp.banco, id, { chat: fake.chat })
    aprovar_pacotes_de_teste(tmp.banco, id)
    const p = texto(fake.pedidos[0])
    expect(p).toContain('roteirista de vídeos')
    expect(p).not.toContain('animados')
    expect(p).toContain('Formato da série')
    expect(p).toContain('GANCHO-fato chocante')
    expect(p).toContain('FECHO-convite final')
    expect(p).toContain('ORIENTA-itens numerados')
    expect(p).toMatch(/títulos em inglês/)
    expect(p).toContain('Público: crianças de 6 a 9 anos')
    expect(p).toMatch(/sem violência gráfica/)
  })

  it('o prompt do bloco 1 leva o gancho e o do último leva o fechamento, com o papel e o idioma do canal', async () => {
    const id = preparar({ idioma: 'pt', publico: 'adultos', feito_para_criancas: false })
    const fake = chat_fake_fases({ episodios: episodios_fake(1, 2) })
    await gerar_plano(tmp.banco, id, { chat: fake.chat })
    aprovar_pacotes_de_teste(tmp.banco, id)
    await gerar_cenas_bloco(tmp.banco, id, 1, 1, { chat: fake.chat })
    await gerar_cenas_bloco(tmp.banco, id, 1, 2, { chat: fake.chat })
    const b1 = texto(fake.pedidos[1])
    const b2 = texto(fake.pedidos[2])
    expect(b1).toContain('GANCHO-fato chocante')
    expect(b1).not.toContain('FECHO-')
    expect(b2).toContain('FECHO-convite final')
    expect(b2).not.toContain('GANCHO-')
    for (const b of [b1, b2]) {
      expect(b).toContain('roteirista de vídeos')
      expect(b).not.toContain('animados')
      expect(b).toContain('TOM-sério')
      expect(b).toMatch(/títulos em português do Brasil/)
      expect(b).toContain('Público: adultos')
      expect(b).not.toMatch(/sem violência gráfica/)
      expect(b).not.toMatch(/Lembrete final de idioma/)
    }
  })

  // Verificação no Chrome: com a linha de idioma só no meio, o modelo seguiu o pt-BR do enredo e dos
  // momentos. Em canal `en`, a última linha do prompt do plano e do bloco repete o idioma.
  it('em canal en, o plano e o bloco terminam com o lembrete de escrever em inglês', async () => {
    const id = preparar({ idioma: 'en', publico: 'adults', feito_para_criancas: false })
    const fake = chat_fake_fases({ episodios: episodios_fake(1, 2) })
    await gerar_plano(tmp.banco, id, { chat: fake.chat })
    aprovar_pacotes_de_teste(tmp.banco, id)
    await gerar_cenas_bloco(tmp.banco, id, 1, 1, { chat: fake.chat })
    for (const pedido of [fake.pedidos[0], fake.pedidos[1]]) {
      const ultima = pedido.messages.map((m) => m.content).join('\n').trim().split('\n').at(-1) ?? ''
      expect(ultima).toMatch(/^Lembrete final de idioma: .*em inglês/)
    }
  })
})

describe('enredo · prompts puros', () => {
  const projeto = { titulo: 'T', descricao: 'D' }
  const canal = { idioma: 'pt' as const, publico: '', feito_para_criancas: false }
  const formato = () => {
    const f = formato_da_serie_teste(5)
    f.dados.forma.gancho = 'GANCHO-x'
    f.dados.corpo = { tipo: 'lista', orientacao: 'ORIENTA-y' }
    return f
  }

  it('o plano: corpo sem documento e em inspiração, não em integral; gancho sempre', () => {
    const entrada = (com_documento: boolean, modo_documento: 'integral' | 'resumo' | 'inspiracao' | null) =>
      ({ formato: formato(), canal, com_documento, modo_documento })
    const sem = montar_prompt_plano(projeto, [], 5, undefined, entrada(false, null))
    const insp = montar_prompt_plano(projeto, [], 5, undefined, entrada(true, 'inspiracao'))
    const integral = montar_prompt_plano(projeto, [], 5, undefined, entrada(true, 'integral'))
    expect(sem).toContain('ORIENTA-y')
    expect(insp).toContain('ORIENTA-y')
    expect(integral).not.toContain('ORIENTA-y')
    expect(integral).toContain('GANCHO-x')
  })

  it('sem entrada de formato os prompts não têm o bloco', () => {
    expect(montar_prompt_plano(projeto, [], 5)).not.toContain('Formato da série')
  })

  it('o lote de documento leva o bloco e o papel; o replanejamento, o papel', () => {
    const e = { formato: formato(), canal, com_documento: true, modo_documento: 'inspiracao' as const }
    for (const seguir of [true, false]) {
      const lote = montar_prompt_lote_documento(projeto, [], '', [{ numero: 1, texto: 'x' }], seguir, undefined, e)
      expect(lote).toContain('roteirista de vídeos')
      expect(lote).not.toContain('animados')
      expect(lote).toContain('GANCHO-x')
    }
    const replano = montar_prompt_replano({
      projeto: { titulo: 'T', descricao: 'D', enredo: null }, memoria: '', restante: [], duracao_min: 5, limite: 3,
    })
    expect(replano).toContain('roteirista de vídeos')
    expect(replano).not.toContain('animados')
  })
})
