// Estado otimista da configuração de voz: o valor é aplicado na hora e volta ao anterior (rollback) se o
// salvamento falhar. Quem persiste é o pai, pelas funções recebidas.
import { useEffect, useMemo, useState } from 'react'
import type { IdiomaVoz, Personagem, Voz } from '@/api'
import { mesma_voz, vozes_em_uso } from '@/componentes/voz/ordem_vozes'

export type ModoVoz = 'narrado' | 'personagens'

export interface VozConfigDados {
  modo: ModoVoz
  voz_narrador: string | null
  personagens: Personagem[]
  vozes: Voz[]
  // vozes-ampliadas · 4.2 · Idioma do canal da série (os seletores filtram por ele).
  idioma?: IdiomaVoz | null
  // vozes-automaticas · 4.4 · Série atual: os seletores escondem as vozes geradas para outra série.
  projeto_id?: string | null
  salvar_modo: (modo: ModoVoz) => Promise<void>
  salvar_voz_narrador: (voz: string) => Promise<void>
  salvar_voz_personagem: (personagem_id: string, voz: string) => Promise<void>
}

const mensagem_de = (e: unknown, padrao: string) => (e instanceof Error && e.message ? e.message : padrao)
const mapa_vozes = (lista: Personagem[], vozes: Voz[]) =>
  Object.fromEntries(lista.map((p) => [p.id, p.voz ?? vozes[0]?.id ?? '']))
const mapa_salvas = (lista: Personagem[]) => Object.fromEntries(lista.map((p) => [p.id, p.voz ?? null]))

export function use_voz_config(d: VozConfigDados) {
  const [modo, set_modo] = useState<ModoVoz>(d.modo)
  const [narrador, set_narrador] = useState<string | null>(d.voz_narrador)
  const [vozes_personagens, set_vozes_personagens] = useState<Record<string, string>>(() => mapa_vozes(d.personagens, d.vozes))
  // Última voz gravada de cada personagem (null = nenhuma); a exibida pode ser só o padrão da lista.
  const [vozes_salvas, set_vozes_salvas] = useState<Record<string, string | null>>(() => mapa_salvas(d.personagens))
  const [erro, set_erro] = useState<string | null>(null)

  useEffect(() => { set_modo(d.modo) }, [d.modo])
  useEffect(() => { set_narrador(d.voz_narrador) }, [d.voz_narrador])
  useEffect(() => {
    set_vozes_personagens(mapa_vozes(d.personagens, d.vozes))
    set_vozes_salvas(mapa_salvas(d.personagens))
    // As vozes só entram como padrão inicial; o original também só reagia à lista de personagens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.personagens])

  // voz-exclusiva-personagem · 5.3 · Vozes salvas no projeto: no seletor de cada dono, as dos outros
  // ficam desativadas com "em uso por <nome>".
  const personagens_salvos = useMemo(
    () => d.personagens.map((p) => ({ ...p, voz: vozes_salvas[p.id] ?? null })),
    [d.personagens, vozes_salvas],
  )
  const em_uso_de = (dono: string) => vozes_em_uso(personagens_salvos, narrador, dono)

  async function trocar_modo(novo: string): Promise<void> {
    if ((novo !== 'narrado' && novo !== 'personagens') || novo === modo) return
    const anterior = modo
    set_modo(novo)
    set_erro(null)
    try {
      await d.salvar_modo(novo)
    } catch (e) {
      set_modo(anterior)
      set_erro(mensagem_de(e, 'Não foi possível salvar o modo de voz.'))
    }
  }

  async function trocar_voz_narrador(nova: string | null): Promise<void> {
    if (!nova || nova === narrador) return
    const anterior = narrador
    set_narrador(nova)
    set_erro(null)
    try {
      await d.salvar_voz_narrador(nova)
    } catch (e) {
      set_narrador(anterior)
      set_erro(mensagem_de(e, 'Não foi possível salvar a voz do narrador.'))
    }
  }

  async function trocar_voz_personagem(p: Personagem, nova: string | null): Promise<void> {
    // Compara com a última voz SALVA, não com a exibida: sem voz salva, a lista mostra a primeira voz só
    // como padrão, e escolher essa mesma voz no seletor precisa gravá-la.
    const salva = vozes_salvas[p.id]
    if (!nova || (salva && mesma_voz(salva, nova))) return
    const anterior = vozes_personagens[p.id]
    set_vozes_personagens((v) => ({ ...v, [p.id]: nova }))
    set_erro(null)
    try {
      await d.salvar_voz_personagem(p.id, nova)
      set_vozes_salvas((v) => ({ ...v, [p.id]: nova }))
    } catch (e) {
      set_vozes_personagens((v) => ({ ...v, [p.id]: anterior ?? '' }))
      set_erro(mensagem_de(e, `Não foi possível salvar a voz de ${p.nome}.`))
    }
  }

  return { idioma: d.idioma, modo, narrador, vozes_personagens, erro, set_erro, em_uso_de, trocar_modo, trocar_voz_narrador, trocar_voz_personagem }
}
