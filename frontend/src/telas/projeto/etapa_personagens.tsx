// Etapa de personagens editável (projetos-e-cast · 5.3): três seções (Personagens, Objetos, Cenários), cada
// uma com cards (salvar pelo PATCH) e "Adicionar" para criar pelo nome (personagem: gênero opcional).
// Edições sobrevivem à re-geração do enredo porque o backend só cria personagens novos.
import { useCallback, useEffect, useState } from 'react'
import { atualizar_personagem, criar_personagem, ErroApi, gerar_referencias_faltantes, listar_vozes, uso_vozes, type FichaPulada, type UsoVoz, type Voz } from '@/api'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { aplicar_jobs_pendentes } from '@/componentes/serie/personagem/use_referencia_ficha'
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
  // referencias-visuais · 5.2 · "Gerar as que faltam": pedido em voo, erro da API (com sugestão) e fichas puladas.
  const [gerando_lote, set_gerando_lote] = useState(false)
  const [erro_lote, set_erro_lote] = useState<{ mensagem: string; sugestao: string | null } | null>(null)
  const [puladas, set_puladas] = useState<FichaPulada[]>([])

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

  async function gerar_que_faltam(): Promise<void> {
    if (!id || gerando_lote) return
    set_erro_lote(null)
    set_puladas([])
    set_gerando_lote(true)
    try {
      const r = await gerar_referencias_faltantes(id)
      aplicar_jobs_pendentes(r.jobs)
      set_puladas(r.puladas)
    } catch (e) {
      set_erro_lote({
        mensagem: e instanceof Error && e.message ? e.message : 'Não foi possível gerar as referências.',
        sugestao: e instanceof ErroApi ? (e.sugestao ?? null) : null,
      })
    } finally {
      set_gerando_lote(false)
    }
  }

  return (
    <section data-testid="etapa-personagens">
      <div className="mb-3 flex justify-end">
        <Button variant="secondary" disabled={gerando_lote} onClick={() => void gerar_que_faltam()}>
          {gerando_lote && <Loader2 className="animate-spin" aria-hidden="true" />}
          Gerar as que faltam
        </Button>
      </div>
      <AlertaErro erro={erro_lote?.mensagem ?? null} testid="referencias-erro" className="mb-3">
        {erro_lote?.sugestao && <p className="mt-1 text-sm">{erro_lote.sugestao}</p>}
      </AlertaErro>
      {puladas.length > 0 && (
        <div className="mb-3 rounded border border-aviso/40 bg-aviso/10 p-3 text-sm" data-testid="referencias-puladas">
          <p className="font-medium">Fichas puladas ({puladas.length})</p>
          <ul className="list-disc pl-5">
            {puladas.map((f) => <li key={f.id}>{f.nome}: {f.motivo}</li>)}
          </ul>
        </div>
      )}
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
