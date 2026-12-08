// voz-provedores · 1.2 · Catálogo unificado de vozes (spec voz-tts — 'Lista de vozes
// disponíveis'; design D2). Cada provedor embrulha a própria listagem (Kokoro local,
// ElevenLabs HTTP) e o catálogo qualifica o id como `<provedor>/<id nativo>`. Provedor
// sem chave (`disponivel: false`) ou sem instalação não é erro: entra em `avisos` e os
// demais continuam.
// Função pura de I/O (só chama `listar`); nunca lança.
import type { GeneroVoz, ProvedorIdVoz } from './voz'
import type { FaixaEtaria } from './vozes_derivadas'

// 'original' = voz pt-BR do motor; 'biblioteca' = voz instalada de outro idioma;
// 'mistura' = id:peso+id:peso; 'ajuste' = @tom/@vel sobre a base; 'clonada' e
// 'design' = voz clonada/gerada no ElevenLabs.
export type OrigemVoz = 'original' | 'biblioteca' | 'mistura' | 'ajuste' | 'clonada' | 'design'

// Voz como o provedor a devolve: `id` nativo (sem prefixo do provedor), metadados
// opcionais. O catálogo completa o que faltar com valores neutros.
export interface VozProvedor {
  id: string
  nome: string
  idioma?: string | null
  genero?: GeneroVoz | null
  faixa_etaria?: FaixaEtaria | null
  origem?: OrigemVoz | null
}

export interface ProvedorVoz {
  nome: ProvedorIdVoz
  aviso_indisponivel: string
  // `false` = provedor sem chave/instalação: o catálogo avisa e não chama `listar`.
  disponivel?: boolean
  listar(): Promise<VozProvedor[]>
  custo_creditos_por_caractere: number
  modelo_padrao: string
}

export interface VozCatalogo {
  id: string
  provedor: ProvedorIdVoz
  voice_id: string
  nome: string
  idioma: string | null
  genero: GeneroVoz | null
  faixa_etaria: FaixaEtaria
  origem: OrigemVoz
  disponivel: true
  custo_creditos_por_caractere: number
  modelo_padrao: string
}

export interface CatalogoVozes {
  vozes: VozCatalogo[]
  avisos: string[]
}

export const AVISO_SEM_PROVEDOR = 'Nenhum provedor de voz está disponível. Instale o Kokoro-TTS no painel Ferramentas ou configure a chave do ElevenLabs.'

// Junta os provedores na ordem recebida e as vozes na ordem de cada provedor.
// Provedor vazio ou que lança vira aviso; nunca derruba o catálogo inteiro.
export async function catalogo_vozes(provedores: ProvedorVoz[]): Promise<CatalogoVozes> {
  const vozes: VozCatalogo[] = []
  const avisos: string[] = []
  for (const provedor of provedores) {
    if (provedor.disponivel === false) {
      avisos.push(provedor.aviso_indisponivel)
      continue
    }
    let lista: VozProvedor[]
    try {
      const resultado = await provedor.listar()
      lista = Array.isArray(resultado) ? resultado : []
    } catch {
      avisos.push(provedor.aviso_indisponivel)
      continue
    }
    if (lista.length === 0) {
      avisos.push(provedor.aviso_indisponivel)
      continue
    }
    const prefixo = `${provedor.nome}/`
    for (const voz of lista) {
      // Aceita id já qualificado pelo próprio provedor e não duplica o prefixo.
      const voice_id = voz.id.startsWith(prefixo) ? voz.id.slice(prefixo.length) : voz.id
      vozes.push({
        id: `${prefixo}${voice_id}`,
        provedor: provedor.nome,
        voice_id,
        nome: voz.nome,
        idioma: voz.idioma ?? null,
        genero: voz.genero ?? null,
        faixa_etaria: voz.faixa_etaria ?? 'adulto',
        origem: voz.origem ?? 'original',
        disponivel: true,
        custo_creditos_por_caractere: provedor.custo_creditos_por_caractere,
        modelo_padrao: provedor.modelo_padrao,
      })
    }
  }
  if (provedores.length === 0) avisos.push(AVISO_SEM_PROVEDOR)
  return { vozes, avisos }
}
