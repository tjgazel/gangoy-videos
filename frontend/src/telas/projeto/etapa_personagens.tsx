// Etapa de personagens editável (projetos-e-cast · 5.3): três seções (Personagens, Objetos, Cenários), cada
// uma com cards (salvar pelo PATCH) e "Adicionar" para criar pelo nome (personagem: gênero opcional).
// Edições sobrevivem à re-geração do enredo porque o backend só cria personagens novos.
import { useCallback, useEffect, useState } from 'react'
import { atualizar_personagem, criar_personagem, listar_vozes, uso_vozes, type UsoVoz, type Voz } from '@/api'
import type { AlteracoesPersonagem } from '@/componentes/serie/card_personagem'
import { SecaoFichas, type DefinicaoSecao, type TipoFicha } from '@/componentes/serie/personagem/secao_fichas'
import { useProjetoAtualStore } from '@/stores/projeto_atual'

const SECOES: DefinicaoSecao[] = [
  { tipo: 'personagem', chave: 'personagens', titulo: 'Personagens', botao: 'personagem', vazio: 'Nenhum personagem neste projeto ainda. Use Adicionar para criar o primeiro.', rotulo: 'Nome do personagem' },
  { tipo: 'objeto', chave: 'objetos', titulo: 'Objetos', botao: 'objeto', vazio: 'Nenhum objeto ainda.', rotulo: 'Nome do objeto' },
  { tipo: 'cenario', chave: 'cenarios', titulo: 'Cenários', botao: 'cenario', vazio: 'Nenhum cenário ainda.', rotulo: 'Nome do cenário' },
]

export default function EtapaPersonagens() {
  const id = useProjetoAtualStore((s) => s.id)
  const fichas = useProjetoAtualStore((s) => s.fichas)
  const [vozes, set_vozes] = useState<Voz[]>([])
  const [uso, set_uso] = useState<UsoVoz[]>([])
  const [adicionando, set_adicionando] = useState<TipoFicha | null>(null)

  const recarregar_uso = useCallback(async () => {
    if (!id) return
    try {
      set_uso(await uso_vozes(id))
    } catch {
      set_uso([]) // informativo: sem o uso, os seletores ficam sem marcador e sem alerta
    }
  }, [id])

  const recarregar_vozes = useCallback(async () => {
    try {
      set_vozes(await listar_vozes())
    } catch {
      set_vozes([]) // informativa: sem a lista o seletor fica desabilitado
    }
  }, [])

  // A store pode estar velha (ex.: um enredo gerado com a página em outra etapa completou o cast).
  useEffect(() => {
    if (id) void useProjetoAtualStore.getState().recarregar_personagens()
  }, [id])

  useEffect(() => {
    void recarregar_vozes().then(recarregar_uso)
  }, [recarregar_vozes, recarregar_uso])

  async function criar(tipo: TipoFicha, nome: string, genero: 'feminino' | 'masculino' | null): Promise<void> {
    if (!id) return
    if (tipo === 'personagem') await criar_personagem(id, genero ? { nome, genero } : { nome })
    else await criar_personagem(id, { nome, tipo })
    await useProjetoAtualStore.getState().recarregar_personagens()
    set_adicionando(null)
  }

  async function salvar(ficha_id: string, alteracoes: AlteracoesPersonagem): Promise<void> {
    await atualizar_personagem(ficha_id, alteracoes)
    await useProjetoAtualStore.getState().recarregar_personagens()
    await recarregar_uso()
  }

  return (
    <section data-testid="etapa-personagens">
      {SECOES.map((s) => (
        <SecaoFichas
          key={s.tipo} secao={s} vozes={vozes} uso={uso} adicionando={adicionando === s.tipo}
          fichas={fichas.filter((f) => (f.tipo ?? 'personagem') === s.tipo)}
          on_adicionar={() => set_adicionando(s.tipo)} on_cancelar={() => set_adicionando(null)}
          on_criar={(nome, genero) => criar(s.tipo, nome, genero)}
          on_salvar={salvar} on_vozes_alteradas={() => void recarregar_vozes()}
        />
      ))}
    </section>
  )
}
