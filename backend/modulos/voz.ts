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

import { ErroOperacional } from './erros'
import { faixa_da_voz, type FaixaEtaria } from './vozes_derivadas'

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

// voz-provedores · D1/1.5 · O resolvedor devolve o id qualificado, com o provedor explícito.
// Voz vazia volta como veio (o projeto sem voz não ganha `kokoro/`); id já qualificado passa
// igual e `eleven/...` fica intacto.
function qualificar_voz(voz: string): string {
  return voz.trim() === '' ? voz : normalizar_id(voz)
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

// projetos-e-cast · D-6 · Gênero da voz e escolha em round-robin por gênero (funções puras).
export type GeneroVoz = 'feminino' | 'masculino'

// vozes-por-idade · D1 · Id de voz com ajuste: `<base>[@tom<+|-><n>][@vel<x>]`. Função pura.
export interface AjusteVoz { base: string; tom: number | null; vel: number | null }

export function separar_ajuste(id: string): AjusteVoz {
  const [base, ...sufixos] = id.split('@')
  let tom: number | null = null
  let vel: number | null = null
  for (const s of sufixos) {
    const t = /^tom([+-]\d+)$/.exec(s)
    const v = /^vel(\d+(?:\.\d+)?)$/.exec(s)
    if (t && tom === null) {
      tom = Number(t[1])
      if (tom < -6 || tom > 6) throw new ErroOperacional('O tom deve ficar entre −6 e +6 semitons.', 'Use um ajuste como @tom+3 (de −6 a +6) na voz.')
    } else if (v && vel === null) {
      vel = Number(v[1])
      if (vel < 0.8 || vel > 1.2) throw new ErroOperacional('A velocidade deve ficar entre 0.8 e 1.2.', 'Use um ajuste como @vel0.92 (de 0.8 a 1.2) na voz.')
    } else {
      throw new ErroOperacional(`Ajuste de voz desconhecido: @${s}.`, 'Use @tom<±n> (−6 a +6) e @vel<x> (0.8 a 1.2).')
    }
  }
  return { base, tom, vel }
}

// voz-provedores · D1 · Id qualificado `<provedor>/<id nativo>`. O primeiro `/` separa o
// provedor; o resto é o id nativo (pode conter `:` da mistura e `@` do ajuste). Id sem `/`
// é legado e vale como Kokoro.
// vozes-gratis · 2.1 · D4 · Lista única dos provedores; prefixo desconhecido é erro.
export const PROVEDORES_VOZ = ['kokoro', 'eleven', 'voxcpm'] as const
export type ProvedorIdVoz = typeof PROVEDORES_VOZ[number]

export interface IdVozSeparado {
  provedor: ProvedorIdVoz
  id: string
}

export function separar_provedor(id: string): IdVozSeparado {
  const barra = id.indexOf('/')
  if (barra === -1) return { provedor: 'kokoro', id }
  const prefixo = id.slice(0, barra)
  if (!(PROVEDORES_VOZ as readonly string[]).includes(prefixo)) {
    throw new ErroOperacional(
      `Provedor de voz desconhecido: ${prefixo}`,
      `Use um id de voz com o prefixo ${PROVEDORES_VOZ.map((p) => `${p}/`).join(', ')} ou um id Kokoro sem prefixo.`,
    )
  }
  return { provedor: prefixo as ProvedorIdVoz, id: id.slice(barra + 1) }
}

// Devolve a forma qualificada; id já qualificado passa igual.
export function normalizar_id(id: string): string {
  const { provedor } = separar_provedor(id)
  return id.startsWith(`${provedor}/`) ? id : `${provedor}/${id}`
}

// voz-provedores · D1 · Assinatura compatível: só o prefixo Kokoro sai. Assim `pf_dora`,
// `kokoro/pf_dora` e `kokoro/pf_dora@tom+3` mantêm o hash antigo (áudio já gerado segue
// válido), enquanto `eleven/...` muda a assinatura e invalida a cena.
export function id_para_assinatura(id: string): string {
  return id.startsWith('kokoro/') ? id.slice('kokoro/'.length) : id
}

// O 2º caractere do id nativo do Kokoro marca o gênero: pf_dora → feminino, pm_alex → masculino.
export function genero_da_voz(id: string): GeneroVoz | null {
  const marca = separar_provedor(id).id.charAt(1)
  if (marca === 'f') return 'feminino'
  if (marca === 'm') return 'masculino'
  return null
}

// Candidatos = vozes do mesmo gênero e da mesma faixa (nula = adulto); sem voz da faixa, as adultas;
// sem gênero ou sem candidato, o banco inteiro (da faixa, senão adultas, senão tudo). O índice é
// `k mod n`, com k = quantas vozes em uso estão entre os candidatos. Banco vazio → null.
export function escolher_voz(vozes: string[], genero: GeneroVoz | null, vozes_em_uso: string[], voz_narrador?: string, faixa?: FaixaEtaria | null): string | null {
  if (vozes.length === 0) return null
  // voz-provedores · 1.1 · Filtro `p` e faixa olham o id nativo; identidade (narrador e
  // vozes em uso) usa o id qualificado normalizado, para não confundir `kokoro/abc` com
  // `eleven/abc`. O candidato é devolvido como recebido, qualificado ou legado.
  const nativo = (id: string) => separar_provedor(id).id
  const identidade = (id: string) => normalizar_id(id)
  // O Kokoro instala vozes de vários idiomas; o app narra em pt-BR (ids com prefixo "p").
  const pt = vozes.filter((id) => nativo(id).startsWith('p'))
  if (pt.length > 0) vozes = pt
  const alvo: FaixaEtaria = faixa ?? 'adulto'
  const da_faixa = vozes.filter((id) => faixa_da_voz(nativo(id)) === alvo)
  const adultas = vozes.filter((id) => faixa_da_voz(nativo(id)) === 'adulto')
  const por_genero = (base: string[]) => (genero ? base.filter((id) => genero_da_voz(id) === genero) : [])
  const do_genero = por_genero(da_faixa).length > 0 ? por_genero(da_faixa) : por_genero(adultas)
  const banco = da_faixa.length > 0 ? da_faixa : adultas.length > 0 ? adultas : vozes
  let candidatos = do_genero.length > 0 ? do_genero : banco
  // O narrador fica fora do rodízio quando sobra outro candidato.
  if (voz_narrador) {
    const sem_narrador = candidatos.filter((id) => identidade(id) !== identidade(voz_narrador))
    if (sem_narrador.length > 0) candidatos = sem_narrador
  }
  const k = vozes_em_uso.filter((id) => candidatos.some((c) => identidade(c) === identidade(id))).length
  return candidatos[k % candidatos.length]
}
