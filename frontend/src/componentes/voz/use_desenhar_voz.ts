// vozes-gratis · 4.2 · Estado e ações da aba "Desenhar" do CriarVoz: descreve e gera 3 variações
// (A, B e C; sementes sorteadas pelo backend) para ouvir lado a lado; salva com a semente da escolhida
// (vozes-padrao 4.7). Com a mesma descrição, gerar de novo (ex.: outra frase) repete as sementes;
// "Outras variações" sorteia três novas. Só a 1ª prévia traduz a descrição (vozes-padrao 4.10): B, C e
// o salvar usam a `descricao_modelo` devolvida, para o som salvo ser o ouvido.
import { useState } from 'react'
import type { ChecagemVoz } from '@compartilhado/contratos/checagem_voz'
import { checar_voz_local, criar_voz_desenhada, previa_voz_desenhada, type VozLocalApi } from '@/api'
import type { FaixaVoz, GeneroVoz } from './campos_genero_faixa'

export const FRASE_PADRAO = 'Olá! Esta é a minha voz. Vou contar esta história com calma, do começo ao fim.'
export const LETRAS = ['A', 'B', 'C'] as const

// `checagem`: undefined = conferindo; null = a checagem falhou ("Não verificada"); senão o resultado.
export interface Variacao { semente: number; audio: string; checagem?: ChecagemVoz | null }
// `descricao` = a digitada (compara se mudou); `descricao_modelo` = a enviada ao VoxCPM2 (salva com a voz).
export interface Variacoes { descricao: string; descricao_modelo: string | null; itens: Variacao[] }

export function mensagem_de(e: unknown, padrao: string): string {
  if (!(e instanceof Error) || !e.message) return padrao
  const sugestao = (e as { sugestao?: string }).sugestao
  return sugestao ? `${e.message} ${sugestao}` : e.message
}

export interface DesenharVozOpcoes {
  genero_inicial?: GeneroVoz | null
  faixa_inicial?: FaixaVoz | null
  projeto_id?: string | null // série do personagem (quando aberto pelo cartão): idioma do canal e vozes da série
  on_salva: (voz: VozLocalApi) => void
  on_fechar: () => void
}

export function use_desenhar_voz(o: DesenharVozOpcoes) {
  const [nome, set_nome] = useState('')
  const [descricao, set_descricao] = useState('')
  const [genero, set_genero] = useState<GeneroVoz | null>(o.genero_inicial ?? null)
  const [faixa, set_faixa] = useState<FaixaVoz | null>(o.faixa_inicial ?? 'adulto')
  const [frase, set_frase] = useState(FRASE_PADRAO)
  const [variacoes, set_variacoes] = useState<Variacoes | null>(null)
  const [escolhida, set_escolhida] = useState(0)
  const [ocupado, set_ocupado] = useState(false)
  const [erro, set_erro] = useState<string | null>(null)

  const descricao_limpa = descricao.trim()
  const ouvida = variacoes?.itens[escolhida] ?? null
  const ouvida_vale = !!ouvida && variacoes?.descricao === descricao_limpa
  const pode_ouvir = !ocupado && descricao_limpa !== ''
  const pode_salvar = !ocupado && nome.trim() !== '' && ouvida_vale

  // Checagem (D9) em segundo plano: não atrasa a prévia; falha vira "Não verificada" (checagem: null).
  async function conferir(item: Variacao, wav_base64: string, texto: string, desc: string): Promise<void> {
    let checagem: ChecagemVoz | null
    try {
      checagem = await checar_voz_local({
        wav_base64, texto, genero, faixa_etaria: faixa, ...(o.projeto_id ? { projeto_id: o.projeto_id } : {}),
      })
    } catch {
      checagem = null
    }
    item.checagem = checagem // o laço de prévias recopia `itens`; sem isto uma prévia nova apagaria a etiqueta
    set_variacoes((atual) => {
      if (!atual || atual.descricao !== desc) return atual
      return { ...atual, itens: atual.itens.map((v) => (v.audio === item.audio ? { ...v, checagem } : v)) }
    })
  }

  // Três prévias em sequência (o motor atende uma por vez); cada uma aparece assim que fica pronta.
  // Sem semente = variação nova; com as sementes já geradas = as mesmas vozes (ex.: com outra frase).
  async function pedir_previa(novas: boolean): Promise<void> {
    if (!pode_ouvir) return
    set_ocupado(true)
    set_erro(null)
    const texto = frase.trim()
    const mesma = variacoes?.descricao === descricao_limpa
    const repetir = !novas && mesma && variacoes ? variacoes.itens.map((v) => v.semente) : []
    let descricao_modelo = mesma ? (variacoes?.descricao_modelo ?? null) : null
    const itens: Variacao[] = []
    set_variacoes({ descricao: descricao_limpa, descricao_modelo, itens: [] })
    set_escolhida(repetir.length > 0 ? escolhida : 0)
    try {
      for (let i = 0; i < LETRAS.length; i++) {
        const semente = repetir[i]
        const r = await previa_voz_desenhada({
          descricao: descricao_modelo ?? descricao_limpa,
          ...(texto ? { texto } : {}),
          ...(semente !== undefined ? { semente } : {}),
        })
        descricao_modelo = r.descricao_modelo
        const item: Variacao = { semente: r.semente, audio: `data:audio/wav;base64,${r.wav_base64}` }
        itens.push(item)
        set_variacoes({ descricao: descricao_limpa, descricao_modelo, itens: [...itens] })
        void conferir(item, r.wav_base64, texto || FRASE_PADRAO, descricao_limpa)
      }
    } catch (e: unknown) {
      set_erro(mensagem_de(e, 'Não foi possível gerar a prévia da voz.'))
    } finally {
      set_ocupado(false)
    }
  }

  async function salvar(): Promise<void> {
    if (!pode_salvar || !ouvida || !variacoes) return
    set_ocupado(true)
    set_erro(null)
    try {
      const voz = await criar_voz_desenhada({
        nome: nome.trim(),
        descricao: variacoes.descricao_modelo ?? variacoes.descricao,
        semente: ouvida.semente,
        genero,
        faixa_etaria: faixa,
      })
      o.on_salva(voz)
      o.on_fechar()
    } catch (e: unknown) {
      set_erro(mensagem_de(e, 'Não foi possível salvar a voz.'))
    } finally {
      set_ocupado(false)
    }
  }

  return {
    nome, set_nome, descricao, set_descricao, genero, set_genero, faixa, set_faixa, frase, set_frase,
    variacoes, escolhida, set_escolhida, ocupado, erro, ouvida_vale, pode_ouvir, pode_salvar, pedir_previa, salvar,
  }
}

export type DesenharVoz = ReturnType<typeof use_desenhar_voz>
