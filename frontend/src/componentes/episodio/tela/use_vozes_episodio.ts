// Vozes de um episódio: um seletor por dono que fala nas cenas, com o uso de vozes do projeto (alerta de
// continuidade). A troca do narrador grava o projeto; a de um personagem, o personagem; depois recarrega.
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  atualizar_projeto, atualizar_voz_personagem, listar_vozes, uso_vozes,
  type Cena, type UsoVoz, type Voz,
} from '@/api'
import { useProjetoAtualStore } from '@/stores/projeto_atual'

export interface DonoVozEpisodio {
  chave: string
  nome: string
  voz: string | null
  genero?: 'feminino' | 'masculino' | null
}

export function use_vozes_episodio(projeto_id: string, cenas_do_ep: Cena[]) {
  const projeto = useProjetoAtualStore((s) => s.projeto)
  const personagens = useProjetoAtualStore((s) => s.personagens)
  const [vozes, setVozes] = useState<Voz[]>([])
  const [uso, setUso] = useState<UsoVoz[]>([])
  const [escolhidas, setEscolhidas] = useState<Record<string, string>>({})
  const [erro, setErro] = useState<string | null>(null)
  const atual = useRef(projeto_id)
  atual.current = projeto_id

  const carregar_uso = useCallback(async (): Promise<void> => {
    const alvo = atual.current
    try {
      const lista = await uso_vozes(alvo)
      if (alvo === atual.current) setUso(lista)
    } catch {
      // informativo: sem o uso, os seletores ficam sem marcador e sem alerta
    }
  }, [])

  useEffect(() => {
    let ativo = true
    void (async () => {
      try {
        const lista = await listar_vozes()
        if (ativo) setVozes(lista)
      } catch {
        if (ativo) setVozes([])
      }
      if (ativo) await carregar_uso()
    })()
    return () => { ativo = false }
  }, [carregar_uso])

  const narrador: DonoVozEpisodio = { chave: 'narrador', nome: 'Narrador', voz: projeto?.voz_narrador || vozes[0]?.id || null }
  let donos: DonoVozEpisodio[]
  if (projeto?.modo_voz === 'narrado') {
    // No modo narrado o áudio usa sempre a voz do narrador: só ele aparece, mesmo sem cena narrada.
    donos = [narrador]
  } else {
    const nomes = new Set(cenas_do_ep.map((c) => (c.falante ?? '').trim()))
    donos = []
    if (cenas_do_ep.some((c) => !c.falante || c.falante === 'narrador')) donos.push(narrador)
    for (const p of personagens) {
      if (nomes.has(p.nome)) donos.push({ chave: p.id, nome: p.nome, voz: p.voz ?? vozes[0]?.id ?? null, genero: p.genero })
    }
  }

  const voz_do = (d: DonoVozEpisodio): string | null => escolhidas[d.chave] ?? d.voz

  async function trocar_voz(chave: string, nova: string | null): Promise<void> {
    if (!nova) return
    setErro(null)
    setEscolhidas((e) => ({ ...e, [chave]: nova }))
    try {
      if (chave === 'narrador') {
        const p = projeto
        if (!p) return
        await atualizar_projeto(projeto_id, {
          titulo: p.titulo, descricao: p.descricao, modelo: p.modelo, estilo: p.estilo, resolucao: p.resolucao,
          duracao_cena_s: p.duracao_cena_s, num_cenas: p.num_cenas, modo_voz: p.modo_voz, voz_narrador: nova,
          checkpoint: p.checkpoint, modo_video: p.modo_video, modelo_movimento: p.modelo_movimento,
          fallback_ken_burns: p.fallback_ken_burns, max_min_episodio: p.max_min_episodio,
        })
      } else {
        await atualizar_voz_personagem(projeto_id, chave, nova)
      }
      await useProjetoAtualStore.getState().recarregar()
      await carregar_uso()
    } catch (e: unknown) {
      setErro(e instanceof Error ? e.message : 'Falha ao salvar a voz.')
    } finally {
      setEscolhidas(({ [chave]: _descartada, ...resto }) => resto)
    }
  }

  return { vozes, uso, donos, voz_do, trocar_voz, erro }
}
