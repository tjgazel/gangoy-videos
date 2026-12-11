// Tela "Nova série": wizard de 3 passos (Formato, Ideia e Técnica), em /canais/:id/series/nova. Lê o canal da
// rota, mostra o nome no topo e cria a série nele. Ao criar: projeto → documento (se houver) →
// personagens-semente (só o nome) → enredo enfileirado → etapa Roteiro (no Resumo fiel: extração de fatos → Plano), onde a geração aparece ao
// vivo. Se as sementes ou o enredo falharem depois de criar o projeto, navega mesmo assim para o
// Roteiro, onde há "Gerar de novo". Canal inexistente mostra a mensagem e o link para /canais.
import { useEffect, useState } from 'react'
import type { Formato } from '@compartilhado/contratos/formato'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { criar_personagem, criar_projeto, enviar_documento, extrair_fatos, gerar_enredo } from '@/api'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { IndicadorPassos } from '@/componentes/serie/nova/indicador_passos'
import { PassoFormato } from '@/componentes/serie/nova/passo_formato'
import { PassoIdeia } from '@/componentes/serie/nova/passo_ideia'
import { PassoTecnica } from '@/componentes/serie/nova/passo_tecnica'
import type { Ideia, ModoVoz, Tecnica } from '@/componentes/serie/nova/tipos'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button, buttonVariants } from '@/components/ui/button'
import { useCanaisStore } from '@/stores/canais'

const IDEIA_INICIAL: Ideia = {
  titulo: '', lore: '', sementes: [], documento: null, pagina_inicio: '', pagina_fim: '',
  modo_documento: 'resumo', nivel_resumo: 'equilibrado',
}
const TECNICA_INICIAL: Tecnica = {
  resolucao: '720p', modo_video: 'ken_burns', modelo_movimento: 'wan',
  visual: 'desenho_2d',
}

export default function NovoProjeto() {
  const navigate = useNavigate()
  const canal_id = String(useParams().id ?? '')
  const atual = useCanaisStore((s) => s.atual)
  const abrir = useCanaisStore((s) => s.abrir)
  const canal = atual?.id === canal_id ? atual : null
  const [lido, set_lido] = useState<string | null>(null)
  const canal_inexistente = lido === canal_id && !canal

  // Canal da rota: carregado pela store (o topo usa o mesmo `atual` para a migalha).
  useEffect(() => {
    if (!canal_id) return
    let ativo = true
    const ja = useCanaisStore.getState().atual?.id === canal_id
    void (ja ? Promise.resolve() : abrir(canal_id)).then(() => {
      if (ativo) set_lido(canal_id)
    })
    return () => {
      ativo = false
    }
  }, [canal_id, abrir])

  const [passo, set_passo] = useState(1)
  const [visitou_tecnica, set_visitou_tecnica] = useState(false)
  const [formato, set_formato] = useState<Formato | null>(null)
  const [formato_valido, set_formato_valido] = useState(false)
  const [enviando, set_enviando] = useState(false)
  const [erro, set_erro] = useState<string | null>(null)
  const [ideia, set_ideia] = useState<Ideia>(IDEIA_INICIAL)
  const [tecnica, set_tecnica] = useState<Tecnica>(TECNICA_INICIAL)
  const [ideia_valida, set_ideia_valida] = useState(false)
  const [tecnica_valida, set_tecnica_valida] = useState(false)
  // Vozes: sem escolha do usuário, o padrão segue o elenco (semente ou documento → uma voz por personagem).
  const [modo_voz_escolhido, set_modo_voz_escolhido] = useState<ModoVoz | null>(null)
  const modo_voz: ModoVoz = modo_voz_escolhido ?? (ideia.sementes.length > 0 || ideia.documento ? 'personagens' : 'narrado')

  function ir_para_tecnica(): void {
    set_visitou_tecnica(true)
    set_passo(3)
  }

  async function submeter(): Promise<void> {
    if (enviando || !canal || !formato) return
    set_erro(null)
    set_enviando(true)
    let id: string
    try {
      // Sem `num_cenas` nem `duracao_cena_s`: o modelo decide a estrutura (D-1).
      const projeto = await criar_projeto({
        canal_id,
        titulo: ideia.titulo.trim(),
        descricao: ideia.lore.trim(),
        resolucao: tecnica.resolucao,
        modo_video: tecnica.modo_video,
        modelo_movimento: tecnica.modelo_movimento,
        visual: tecnica.visual,
        formato_id: formato.id,
        modo_voz,
        modo_documento: ideia.modo_documento ?? 'resumo',
        nivel_resumo: ideia.nivel_resumo ?? 'equilibrado',
      })
      id = projeto.id
    } catch (e: unknown) {
      set_erro(e instanceof Error ? e.message : 'Erro ao criar o projeto.')
      set_enviando(false)
      return
    }
    // Documento recusado: o projeto criado fica; mostra erro e sugestão e não gera sementes nem enredo.
    if (ideia.documento) {
      try {
        const { pagina_inicio, pagina_fim } = ideia
        if (pagina_inicio || pagina_fim) await enviar_documento(id, ideia.documento, { pagina_inicio, pagina_fim })
        else await enviar_documento(id, ideia.documento)
      } catch (e: unknown) {
        const mensagem = e instanceof Error ? e.message : 'Erro ao enviar o documento.'
        const sugestao = (e as { sugestao?: string }).sugestao
        set_erro(sugestao ? `${mensagem} ${sugestao}` : mensagem)
        set_enviando(false)
        return
      }
    }
    // Projeto criado: falhas daqui em diante não impedem de abrir o Roteiro (lá há "Gerar de novo").
    for (const nome of ideia.sementes) {
      try {
        await criar_personagem(id, { nome })
      } catch {
        // a semente pode ser adicionada depois na etapa Personagens
      }
    }
    // Resumo fiel: primeiro a IA extrai os fatos; o enredo só sai do "Gerar episódios" no Plano.
    const resumo = !!ideia.documento && (ideia.modo_documento ?? 'resumo') === 'resumo'
    try {
      if (resumo) await extrair_fatos(id)
      else await gerar_enredo(id)
    } catch {
      // o Plano oferece "Extrair fatos" e o Roteiro, "Gerar de novo"
    }
    set_enviando(false)
    void navigate(`/projetos/${id}/${resumo ? 'plano' : 'roteiro'}`)
  }

  return (
    <div className="mx-auto max-w-3xl p-6 pb-16" data-testid="tela-novo-projeto">
      {canal_inexistente ? (
        <Alert variant="destructive" data-testid="canal-inexistente">
          <AlertDescription className="flex flex-wrap items-center gap-2">
            Canal não encontrado.
            <Link to="/canais" data-testid="link-canais" className={buttonVariants({ variant: 'ghost' })}>
              Voltar aos canais
            </Link>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <Link
            to={`/canais/${canal_id}/series`}
            data-testid="btn-voltar"
            className={buttonVariants({ variant: 'ghost' }) + ' mb-2'}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Voltar
          </Link>

          <h1 className="mb-6 text-3xl font-semibold">{canal ? `Nova série em ${canal.nome}` : 'Nova série'}</h1>

          <div className="rounded-lg border" data-testid="wizard-novo-projeto">
            <IndicadorPassos passos={['Formato', 'Ideia', 'Técnica']} atual={passo} />
            <div className="p-6">
              <div hidden={passo !== 1}>
                <PassoFormato valor={formato?.id ?? null} on_change={set_formato} on_valido={set_formato_valido} />
              </div>
              <div hidden={passo !== 2}>
                <PassoIdeia valor={ideia} minutos={formato?.dados.forma.duracao_min} on_change={set_ideia} on_valido={set_ideia_valida} />
              </div>
              {visitou_tecnica && (
                <div hidden={passo !== 3}>
                  <PassoTecnica
                    valor={tecnica}
                    modo_voz={modo_voz}
                    on_change={set_tecnica}
                    on_modo_voz={set_modo_voz_escolhido}
                    on_valido={set_tecnica_valida}
                  />
                </div>
              )}
            </div>

            {erro && <AlertaErro erro={erro} testid="alerta-erro" className="mx-6 mb-4 w-auto" />}

            <div className="flex items-center justify-between p-6 pt-2">
              {passo > 1 ? (
                <Button type="button" variant="ghost" disabled={enviando} data-testid="btn-passo-anterior" onClick={() => set_passo(passo - 1)}>
                  {passo === 3 ? 'Voltar ao passo Ideia' : 'Voltar ao passo Formato'}
                </Button>
              ) : (
                <span />
              )}
              {passo === 1 && (
                <Button type="button" disabled={!formato_valido} data-testid="btn-continuar" onClick={() => set_passo(2)}>
                  Continuar
                </Button>
              )}
              {passo === 2 && (
                <Button type="button" disabled={!ideia_valida} data-testid="btn-continuar" onClick={ir_para_tecnica}>
                  Continuar
                </Button>
              )}
              {passo === 3 && (
                <Button
                  type="button"
                  disabled={enviando || !formato_valido || !ideia_valida || !tecnica_valida}
                  data-testid="btn-criar"
                  onClick={() => void submeter()}
                >
                  {enviando && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                  Criar
                </Button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
