// F3 · T-1 · Resolução de voz (spec voz-tts — 'Resolução de voz por projeto e cena').
// Função pura e determinística (design D-5): escolhe o id de voz a usar na
// síntese de uma cena a partir do modo do projeto, do falante da cena e da voz
// de cada personagem. Regras, nesta ordem:
//   1) modo "narrado"                 → voz do narrador (sempre)
//   2) falante "narrador"/vazio/null  → voz do narrador
//   3) falante = personagem com voz   → voz desse personagem
//   4) falante desconhecido            → voz do narrador (defensivo)
//   5) personagem sem voz (modo "personagens") → lança "<nome> está sem voz." (voz-exclusiva-personagem
//      1.3), sem cair no narrador. `voz_da_cena` é a versão que não lança (devolve null nesse caso).
// Tipos estruturais próprios (o campo `voz` ainda não existe em `personagens`).

import { e_narrador_padrao } from '../../compartilhado/contratos/vozes_padrao'
import { ErroOperacional } from '../nucleo/erros'

export type ModoVoz = 'narrado' | 'personagens'

export interface VozProjetoInput {
  modo_voz: ModoVoz
  voz_narrador: string
}

export interface VozPersonagemInput {
  nome: string
  voz: string | null
}

export interface CenaVoz {
  falante: string | null
}

// vozes-padrao · 2.1 · O id já é gravado qualificado (`voxcpm/<id>`); o resolvedor o devolve
// como está, sem prefixar nada. Um id antigo (sem `voxcpm/`) é recusado na síntese, não aqui.
function qualificar_voz(voz: string): string {
  return voz.trim()
}

// D-5: voz da cena conforme modo + falante, sem lançar. null = o falante é um personagem do projeto
// sem voz (modo "personagens"); quem chama decide o que fazer (assinatura, listagem de uso).
export function voz_da_cena(
  projeto: Pick<VozProjetoInput, 'modo_voz' | 'voz_narrador'>,
  personagens: VozPersonagemInput[],
  cena: CenaVoz,
): string | null {
  // R1: modo "narrado" usa a voz do narrador, independentemente do falante.
  if (projeto.modo_voz === 'narrado') return qualificar_voz(projeto.voz_narrador)

  const falante = (cena.falante ?? '').trim()

  // R2: falante "narrador" (ou ausente/vazio/whitespace) usa a voz do narrador.
  if (falante === '' || falante === 'narrador') return qualificar_voz(projeto.voz_narrador)

  // R3/R5: falante é um personagem existente (nome, trim): a voz dele, ou null se não tiver.
  const personagem = personagens.find((p) => p.nome.trim() === falante)
  if (personagem) return (personagem.voz ?? '').trim() !== '' ? qualificar_voz(personagem.voz as string) : null

  // R4: falante desconhecido → voz do narrador (defensivo).
  return qualificar_voz(projeto.voz_narrador)
}

// D-5 + voz-exclusiva-personagem · D2 · Como `voz_da_cena`, mas o personagem sem voz lança
// `ErroOperacional` (última defesa da síntese: nunca gera a fala com a voz do narrador).
export function resolver_voz(
  projeto: Pick<VozProjetoInput, 'modo_voz' | 'voz_narrador'>,
  personagens: VozPersonagemInput[],
  cena: CenaVoz,
): string {
  const voz = voz_da_cena(projeto, personagens, cena)
  if (voz !== null) return voz
  const nome = (cena.falante ?? '').trim()
  throw new ErroOperacional(`${nome} está sem voz.`, `Crie ou escolha uma voz para ${nome} na etapa Personagens.`)
}

// projetos-e-cast · D-6 · Escolha em round-robin por gênero e faixa (função pura).
export type GeneroVoz = 'feminino' | 'masculino'
export type FaixaEtaria = 'crianca' | 'adulto' | 'idoso'

// vozes-padrao · 2.1 · D6 · O único provedor é o VoxCPM2. Id qualificado `voxcpm/<id nativo>`;
// o primeiro `/` separa o provedor. Id sem prefixo ou com outro prefixo é recusado.
export const PROVEDORES_VOZ = ['voxcpm'] as const
export type ProvedorIdVoz = typeof PROVEDORES_VOZ[number]

export interface IdVozSeparado {
  provedor: ProvedorIdVoz
  id: string
}

export function separar_provedor(id: string): IdVozSeparado {
  const barra = id.indexOf('/')
  if (barra === -1) {
    throw new ErroOperacional(
      `Voz sem o prefixo voxcpm/: ${id}`,
      'Escolha uma voz do VoxCPM2 para o narrador ou o personagem e gere a cena de novo.',
    )
  }
  const prefixo = id.slice(0, barra)
  if (!(PROVEDORES_VOZ as readonly string[]).includes(prefixo)) {
    throw new ErroOperacional(
      `Provedor de voz desconhecido: ${prefixo}`,
      'Escolha uma voz do VoxCPM2 (id com o prefixo voxcpm/) e gere a cena de novo.',
    )
  }
  return { provedor: prefixo as ProvedorIdVoz, id: id.slice(barra + 1) }
}

// vozes-padrao · D6 · A assinatura usa o id como está: um id antigo (`pf_dora`, `kokoro/...`)
// difere do id novo, e a cena com áudio antigo aparece desatualizada.
export function id_para_assinatura(id: string): string {
  return id
}

// vozes-padrao · D5 · Voz do banco com o gênero e a faixa salvos (faixa nula conta como adulto).
export interface VozBanco {
  id: string
  genero: GeneroVoz | null
  faixa_etaria: FaixaEtaria | null
}

// vozes-ampliadas · 3.1 · D8 · Candidatas = vozes do mesmo gênero e da mesma faixa (faixa nula da voz
// e do personagem conta como adulto), fora a voz do narrador do projeto e as vozes padrão de narrador.
// `vozes_em_uso` traz uma entrada por personagem, com repetições. Escolhe a primeira candidata livre na
// ordem recebida (catálogo, padrão primeiro); sem livre, a candidata menos usada, com empate pela
// ordem do catálogo. Sem candidata, sem gênero ou banco vazio → null (não cai em outra faixa nem gênero).
export function escolher_voz(vozes: VozBanco[], genero: GeneroVoz | null, vozes_em_uso: string[], voz_narrador?: string, faixa?: FaixaEtaria | null): string | null {
  if (vozes.length === 0 || !genero) return null
  const alvo: FaixaEtaria = faixa ?? 'adulto'
  const narrador = voz_narrador?.trim()
  const usos = new Map<string, number>()
  for (const id of vozes_em_uso) usos.set(id, (usos.get(id) ?? 0) + 1)
  const candidatas = vozes.filter((v) =>
    v.genero === genero &&
    (v.faixa_etaria ?? 'adulto') === alvo &&
    v.id !== narrador &&
    !e_narrador_padrao(v.id))
  let escolhida: VozBanco | null = null
  let menor = Infinity
  for (const v of candidatas) {
    const n = usos.get(v.id) ?? 0
    if (n === 0) return v.id
    if (n < menor) { menor = n; escolhida = v }
  }
  return escolhida?.id ?? null
}

// voz-exclusiva-personagem · D1 · Nomes dos personagens sem voz (nula ou vazia) no modo "personagens";
// no modo "narrado" nunca há pendência.
export function pendencias_voz(personagens: { nome: string; voz: string | null }[], modo_voz: string): string[] {
  if (modo_voz !== 'personagens') return []
  return personagens.filter((p) => !p.voz?.trim()).map((p) => p.nome)
}
