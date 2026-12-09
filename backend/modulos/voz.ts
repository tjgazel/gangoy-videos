// F3 · T-1 · Resolução de voz (spec voz-tts — 'Resolução de voz por projeto e cena').
// Função pura e determinística (design D-5): escolhe o id de voz a usar na
// síntese de uma cena a partir do modo do projeto, do falante da cena e da voz
// de cada personagem. Regras, nesta ordem:
//   1) modo "narrado"                 → voz do narrador (sempre)
//   2) falante "narrador"/vazio/null  → voz do narrador
//   3) falante = personagem com voz   → voz desse personagem
//   4) personagem sem voz / falante desconhecido → voz do narrador (defensivo)
// NUNCA lança: qualquer falha ou dado ausente cai na voz do narrador.
// Tipos estruturais próprios (o campo `voz` ainda não existe em `personagens`).

import { e_narrador_padrao } from '../../compartilhado/contratos/vozes_padrao'
import { ErroOperacional } from './erros'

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

// D-5: resolve, para uma cena, o id de voz a usar conforme modo + falante.
export function resolver_voz(
  projeto: Pick<VozProjetoInput, 'modo_voz' | 'voz_narrador'>,
  personagens: VozPersonagemInput[],
  cena: CenaVoz,
): string {
  // R1: modo "narrado" usa a voz do narrador, independentemente do falante.
  if (projeto.modo_voz === 'narrado') return qualificar_voz(projeto.voz_narrador)

  const falante = (cena.falante ?? '').trim()

  // R2: falante "narrador" (ou ausente/vazio/whitespace) usa a voz do narrador.
  if (falante === '' || falante === 'narrador') return qualificar_voz(projeto.voz_narrador)

  // R3: falante é um personagem existente (nome, trim) com voz não vazia → voz dele.
  const personagem = personagens.find((p) => p.nome.trim() === falante)
  if (personagem && (personagem.voz ?? '').trim() !== '') return qualificar_voz(personagem.voz as string)

  // R4: personagem sem voz ou falante desconhecido → fallback defensivo no narrador.
  return qualificar_voz(projeto.voz_narrador)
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

// Candidatos = vozes do mesmo gênero e da mesma faixa (nula = adulto); sem voz da faixa, as adultas;
// sem gênero ou sem candidato, o banco inteiro (da faixa, senão adultas, senão tudo). O índice é
// `k mod n`, com k = quantas vozes em uso estão entre os candidatos. Banco vazio → null.
export function escolher_voz(vozes: VozBanco[], genero: GeneroVoz | null, vozes_em_uso: string[], voz_narrador?: string, faixa?: FaixaEtaria | null): string | null {
  if (vozes.length === 0) return null
  const faixa_de = (v: VozBanco): FaixaEtaria => v.faixa_etaria ?? 'adulto'
  const alvo: FaixaEtaria = faixa ?? 'adulto'
  const da_faixa = vozes.filter((v) => faixa_de(v) === alvo)
  const adultas = vozes.filter((v) => faixa_de(v) === 'adulto')
  const por_genero = (base: VozBanco[]) => (genero ? base.filter((v) => v.genero === genero) : [])
  const do_genero = por_genero(da_faixa).length > 0 ? por_genero(da_faixa) : por_genero(adultas)
  const banco = da_faixa.length > 0 ? da_faixa : adultas.length > 0 ? adultas : vozes
  let candidatos = (do_genero.length > 0 ? do_genero : banco).map((v) => v.id)
  // O narrador do projeto e as vozes padrão de narrador ficam fora do rodízio quando sobra outro candidato.
  const narrador = voz_narrador?.trim()
  const sem_narrador = candidatos.filter((id) => id !== narrador && !e_narrador_padrao(id))
  if (sem_narrador.length > 0) candidatos = sem_narrador
  const k = vozes_em_uso.filter((id) => candidatos.includes(id)).length
  return candidatos[k % candidatos.length]
}
