// vozes-padrao · 4.4 · Lista do seletor de voz (spec telas-projeto — "Lista de vozes por gênero e
// idioma" e "Etiqueta da voz no seletor"). Só existe o VoxCPM2: os ids chegam como `voxcpm/<id>`.
// As vozes padrão vêm primeiro, na ordem de VOZES_PADRAO (criança, adulto, idoso, narrador), e
// depois as criadas pelo usuário, por nome. Com gênero, a lista mostra só as vozes dele, mais a
// selecionada de outro gênero (no fim), para o campo não ficar vazio.
import { PREFIXO_ID_PADRAO, VOZES_PADRAO, e_voz_padrao } from '@compartilhado/contratos/vozes_padrao'
import type { FaixaEtaria, IdiomaVoz, Voz, VozCatalogo } from '@/api'

export type GeneroSeletor = 'feminino' | 'masculino' | null | undefined

// Voz aceita pelo seletor: a `Voz` com os metadados opcionais do catálogo.
export type VozSeletor = Voz & Partial<Pick<VozCatalogo, 'provedor' | 'idioma' | 'origem' | 'padrao' | 'fonte' | 'licenca' | 'link_fonte' | 'projeto_id'>>

const PREFIXO_PROVEDOR = 'voxcpm/'

// `padrao-adulto_f1` e `voxcpm/padrao-adulto_f1` são a mesma voz.
export function normalizar_id_voz(id: string): string {
  return id.startsWith(PREFIXO_PROVEDOR) ? id : `${PREFIXO_PROVEDOR}${id}`
}

export function mesma_voz(a: string | null | undefined, b: string | null | undefined): boolean {
  return !!a && !!b && normalizar_id_voz(a) === normalizar_id_voz(b)
}

const eh_padrao = (v: VozSeletor): boolean => v.padrao ?? e_voz_padrao(v.id)

// Posição na lista de vozes padrão; chave desconhecida vai depois das conhecidas.
const POSICAO_PADRAO = new Map<string, number>(VOZES_PADRAO.map((p, i) => [`${PREFIXO_PROVEDOR}${PREFIXO_ID_PADRAO}${p.chave}`, i]))
const posicao_padrao = (v: VozSeletor): number => POSICAO_PADRAO.get(normalizar_id_voz(v.id)) ?? VOZES_PADRAO.length

export function etiqueta_voz(v: VozSeletor): 'Padrão' | 'Design' | 'Clonada' {
  if (eh_padrao(v)) return 'Padrão'
  return v.origem === 'clonada' ? 'Clonada' : 'Design'
}

const TEXTO_FAIXA: Record<FaixaEtaria, string> = { crianca: 'Criança', adulto: 'Adulto', idoso: 'Idoso' }

export function etiqueta_faixa(v: VozSeletor): string | null {
  return v.faixa_etaria ? TEXTO_FAIXA[v.faixa_etaria] ?? null : null
}

function ordenar<T extends VozSeletor>(l: T[]): T[] {
  const padrao = l.filter(eh_padrao).sort((a, b) => posicao_padrao(a) - posicao_padrao(b))
  const usuario = l.filter((v) => !eh_padrao(v)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  return [...padrao, ...usuario]
}

export function vozes_do_seletor<T extends VozSeletor>(
  vozes: T[],
  genero: GeneroSeletor,
  selecionada: string | null | undefined,
  idioma?: IdiomaVoz | null,
  projeto_id?: string | null,
): T[] {
  // vozes-ampliadas · 4.1 · Com idioma do canal: as desse idioma e as sem idioma; a selecionada de
  // outro idioma ou de outro gênero entra no fim. Sem idioma informado, não filtra por idioma.
  // vozes-automaticas · 4.4 · Com a série atual: a voz gerada para outra série fica de fora. Sem série
  // (Gerenciar vozes), não filtra. A selecionada de outra série entra no fim, como no idioma.
  const da_serie = (v: T) => !projeto_id || !v.projeto_id || v.projeto_id === projeto_id
  const serve = (v: T) => (!idioma || !v.idioma || v.idioma === idioma) && da_serie(v)
  const do_genero = vozes.filter((v) => (!genero || v.genero === genero) && serve(v))
  const extra = vozes.filter((v) => !do_genero.includes(v) && mesma_voz(v.id, selecionada))
  return [...ordenar(do_genero), ...extra]
}

// voz-exclusiva-personagem · 5.3 · Mapa das vozes já usadas no projeto, para o seletor desativá-las:
// id normalizado → "em uso por <nome>" ou "em uso pelo narrador". `dono` é o id do personagem do
// seletor (fica fora do mapa) ou 'narrador' (o mapa leva só os personagens).
export function vozes_em_uso(
  personagens: ReadonlyArray<{ id: string; nome: string; voz?: string | null }>,
  voz_narrador: string | null | undefined,
  dono: string,
): Record<string, string> {
  const mapa: Record<string, string> = {}
  if (dono !== 'narrador' && voz_narrador?.trim()) mapa[normalizar_id_voz(voz_narrador)] = 'em uso pelo narrador'
  for (const p of personagens) {
    if (p.id === dono || !p.voz?.trim()) continue
    mapa[normalizar_id_voz(p.voz)] ??= `em uso por ${p.nome}`
  }
  return mapa
}
