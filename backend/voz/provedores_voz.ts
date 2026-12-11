// voz-provedores · 1.2 · Catálogo de vozes (spec voz-tts — 'Catálogo de vozes do VoxCPM2').
// vozes-padrao · 3.4 · O único provedor é o VoxCPM2; o catálogo qualifica o id como
// `voxcpm/<id nativo>`. Motor não pronto (`disponivel: false`) ou sem vozes não é erro: entra
// em `avisos`.
// Função pura de I/O (só chama `listar`); nunca lança.
import type { FaixaEtaria, GeneroVoz, ProvedorIdVoz } from './voz'
import { AVISO_VOXCPM_AUSENTE } from './provedor_voxcpm'

// 'design' = voz desenhada por descrição; 'clonada' = voz clonada de um áudio.
export type OrigemVoz = 'clonada' | 'design'

// Voz como o provedor a devolve: `id` nativo (sem prefixo do provedor), metadados
// opcionais. O catálogo completa o que faltar com valores neutros.
export interface VozProvedor {
  id: string
  nome: string
  idioma?: string | null
  genero?: GeneroVoz | null
  faixa_etaria?: FaixaEtaria | null
  origem?: OrigemVoz | null
  padrao?: boolean // vozes-padrao: voz padrão do VoxCPM2
  // vozes-ampliadas · 2.3 · Só a voz padrão clonada traz a origem e a licença da amostra.
  fonte?: string | null
  licenca?: string | null
  link_fonte?: string | null
  // vozes-automaticas · 1.3: série dona da voz gerada (ausente nas vozes padrão e do usuário).
  projeto_id?: string | null
}

export interface ProvedorVoz {
  nome: ProvedorIdVoz
  aviso_indisponivel: string
  // `false` = motor não pronto: o catálogo avisa e não chama `listar`.
  disponivel?: boolean
  listar(): Promise<VozProvedor[]>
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
  padrao: boolean
  fonte?: string | null
  licenca?: string | null
  link_fonte?: string | null
  projeto_id?: string | null
  disponivel: true
}

export interface CatalogoVozes {
  vozes: VozCatalogo[]
  avisos: string[]
}

// Sem o VoxCPM2 ligado: o mesmo aviso do motor ausente (exige NVIDIA com 8 GB).
export const AVISO_SEM_PROVEDOR = AVISO_VOXCPM_AUSENTE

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
        origem: voz.origem ?? 'design',
        padrao: voz.padrao ?? false,
        ...(voz.projeto_id ? { projeto_id: voz.projeto_id } : {}),
        ...(voz.fonte ? { fonte: voz.fonte, licenca: voz.licenca ?? null, link_fonte: voz.link_fonte ?? null } : {}),
        disponivel: true,
      })
    }
  }
  if (provedores.length === 0) avisos.push(AVISO_SEM_PROVEDOR)
  return { vozes, avisos }
}
