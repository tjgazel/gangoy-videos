// Detecção de português e tradução via Ollama (pt <-> en), com validação do resultado.
import { z } from 'zod'
import { chamar_ollama_json, pedido_das_fases, type FuncaoChatOllama } from '../roteiro/enredo'
import { ErroOperacional } from '../nucleo/erros'

const TENTATIVAS = 2
const ACENTOS = /[ãõçáéíóúâêôà]/gi
const PALAVRAS_PT = ['que', 'com', 'uma', 'não', 'para', 'da', 'das', 'dos', 'ela', 'ele', 'seu', 'sua', 'cabelo', 'olhos', 'pele', 'roupa']

function escapar(nome: string): string {
  return nome.replace(/[.*+?^$(){}|[\]\\]/g, (c) => `\\${c}`)
}

// \b do JS não reconhece letras acentuadas: as bordas usam lookarounds Unicode.
function palavra_inteira(alternativas: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternativas})(?![\\p{L}\\p{N}])`, 'giu')
}

export function parece_portugues(texto: string, nomes: string[] = []): boolean {
  const validos = nomes.map((n) => n.trim()).filter((n) => n !== '')
  const limpo = validos.length > 0 ? texto.replace(palavra_inteira(validos.map(escapar).join('|')), ' ') : texto
  const acentos = limpo.match(ACENTOS)?.length ?? 0
  const palavras = limpo.match(palavra_inteira(PALAVRAS_PT.join('|')))?.length ?? 0
  return acentos + palavras >= 2
}

const esquema = z.object({ ok: z.literal(true), texto: z.string().trim().min(1) })

function montar_prompt(texto: string, idioma: string, nomes: string[]): string {
  const linhas = [`Traduza fielmente o texto abaixo para ${idioma}, sem acrescentar nem omitir informação.`]
  if (nomes.length > 0) linhas.push(`Mantenha estes nomes próprios sem traduzir: ${nomes.join(', ')}.`)
  linhas.push('Responda somente com JSON no formato {"ok": true, "texto": "..."}.', '', 'Texto:', texto)
  return linhas.join('\n')
}

async function tentar_traduzir(
  chat: FuncaoChatOllama,
  modelo: string,
  prompt: string,
  aceitar: (resultado: string) => boolean,
  mensagem_erro: string,
  sugestao: string,
  signal?: AbortSignal,
): Promise<string> {
  for (let i = 0; i < TENTATIVAS; i++) {
    const bruto = await chamar_ollama_json(chat, pedido_das_fases(modelo, prompt), signal)
    const valido = esquema.safeParse(bruto)
    if (valido.success && aceitar(valido.data.texto)) return valido.data.texto
  }
  throw new ErroOperacional(mensagem_erro, sugestao)
}

export async function garantir_ingles(
  chat: FuncaoChatOllama,
  modelo: string,
  texto: string,
  nomes: string[] = [],
  signal?: AbortSignal,
): Promise<string> {
  if (!parece_portugues(texto, nomes)) return texto
  return tentar_traduzir(
    chat,
    modelo,
    montar_prompt(texto, 'o inglês', nomes),
    (r) => !parece_portugues(r, nomes),
    'Não foi possível traduzir o texto para o inglês.',
    'Escreva o texto em inglês ou tente de novo.',
    signal,
  )
}

export async function traduzir(
  chat: FuncaoChatOllama,
  modelo: string,
  texto: string,
  direcao: 'pt_en' | 'en_pt',
  nomes: string[] = [],
  signal?: AbortSignal,
): Promise<string> {
  const para_ingles = direcao === 'pt_en'
  return tentar_traduzir(
    chat,
    modelo,
    montar_prompt(texto, para_ingles ? 'o inglês' : 'o português do Brasil', nomes),
    para_ingles ? (r) => !parece_portugues(r, nomes) : () => true,
    para_ingles ? 'Não foi possível traduzir o texto para o inglês.' : 'Não foi possível traduzir o texto para o português.',
    para_ingles ? 'Escreva o texto em inglês ou tente de novo.' : 'Tente de novo.',
    signal,
  )
}
