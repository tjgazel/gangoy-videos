// Rotas do app. Hash history: funciona com file:// no build.
// A migalha do topo fica em `handle.migalha`; `handle.projeto` marca a rota pai de projeto (o topo mostra o título dele).
import { createHashRouter, redirect, type RouteObject } from 'react-router'
import { listar_episodios } from '@/api'
import Inicio from './telas/inicio'
import Canais from './telas/canais'
import NovoProjeto from './telas/novo_projeto'
import LayoutCanal from './telas/canal/layout_canal'
import Referencias from './telas/referencias'
import LayoutDescobrir from './telas/descobrir/layout_descobrir'
import Radar from './telas/descobrir/radar'
import Formatos from './telas/formatos'
import Jobs from './telas/jobs'
import Modelos from './telas/modelos'
import Sistema from './telas/sistema'
import Configuracoes from './telas/configuracoes'
import LayoutProjeto from './telas/projeto/layout_projeto'
import AbaEpisodios from './telas/projeto/aba_episodios'
import EtapaPersonagens from './telas/projeto/etapa_personagens'
import AbaPlano from './telas/projeto/aba_plano'
import AbaVideos from './telas/projeto/aba_videos'
import AbaConfiguracoes from './telas/projeto/aba_configuracoes'
import EditarEpisodio from './telas/projeto/editar_episodio'
import { App } from './App'
import { ErroRota } from './componentes/erro_rota'

export interface MetaRota {
  migalha?: string | string[]
  projeto?: boolean
}

// Abas do canal (layout_canal); a primeira é o destino padrão.
export const ABAS_CANAL = ['visao-geral', 'series', 'identidade', 'referencias'] as const

// Sem aba na URL: sem episódios ou plano não aprovado -> plano; senão episódios (API fora do ar: episódios).
async function abrir_projeto({ params }: { params: { id?: string } }) {
  const id = String(params.id)
  let aba = 'episodios'
  try {
    const { plano_aprovado, episodios } = await listar_episodios(id)
    if (episodios.length === 0 || !plano_aprovado) aba = 'plano'
  } catch {
    // API fora do ar: cai em episodios
  }
  return redirect(`/projetos/${id}/${aba}`)
}

const para = (destino: string) => () => redirect(destino)
const para_projeto = (aba: string) => ({ params }: { params: { id?: string } }) => redirect(`/projetos/${params.id}/${aba}`)
const meta = (m: MetaRota): MetaRota => m

export const rotas: RouteObject[] = [
  {
    path: '/',
    element: <App />,
    // errorElement em cada filha (não na raiz): erro de render numa tela mantém o shell (App) visível.
    children: ([
      { index: true, loader: para('/inicio') },
      { path: 'inicio', id: 'inicio', element: <Inicio />, handle: meta({ migalha: 'Início' }) },
      { path: 'canais', id: 'canais', element: <Canais />, handle: meta({ migalha: 'Canais' }) },
      // O wizard vem antes das abas do canal (rota estática ganha de qualquer forma, mas fica explícito).
      {
        path: 'canais/:id/series/nova',
        id: 'nova-serie',
        element: <NovoProjeto />,
        handle: meta({ migalha: ['Canais', 'Nova série'] }),
      },
      // /canais/:id/:aba : sem aba ou com aba inválida -> visao-geral.
      { path: 'canais/:id', loader: ({ params }) => redirect(`/canais/${params.id}/visao-geral`) },
      // O React Router não aceita regex no parâmetro: uma rota por aba válida (mesmo layout).
      ...ABAS_CANAL.map(
        (aba): RouteObject => ({
          path: `canais/:id/${aba}`,
          id: `canal-${aba}`,
          element: <LayoutCanal />,
          handle: meta({ migalha: 'Canais' }),
        }),
      ),
      { path: 'canais/:id/:aba', loader: ({ params }) => redirect(`/canais/${params.id}/visao-geral`) },
      // Descobrir: abas Radar e Biblioteca. A migalha fica nas filhas também (a mais interna vence no topo).
      {
        path: 'descobrir',
        id: 'descobrir',
        element: <LayoutDescobrir />,
        handle: meta({ migalha: 'Descobrir' }),
        children: [
          { index: true, loader: para('/descobrir/radar') },
          { path: 'radar', id: 'descobrir-radar', element: <Radar />, handle: meta({ migalha: 'Descobrir' }) },
          { path: 'biblioteca', id: 'descobrir-biblioteca', element: <Referencias />, handle: meta({ migalha: 'Descobrir' }) },
        ],
      },
      { path: 'formatos', id: 'formatos', element: <Formatos />, handle: meta({ migalha: 'Formatos' }) },
      { path: 'fila', id: 'fila', element: <Jobs />, handle: meta({ migalha: 'Fila e GPU' }) },
      { path: 'modelos', id: 'modelos', element: <Modelos />, handle: meta({ migalha: 'Modelos' }) },
      { path: 'sistema', id: 'sistema', element: <Sistema />, handle: meta({ migalha: 'Sistema' }) },
      { path: 'configuracoes', id: 'configuracoes', element: <Configuracoes />, handle: meta({ migalha: 'Configurações' }) },
      // Rotas antigas (redirect não deixa a antiga no histórico, como replace).
      { path: 'jobs', loader: ({ request }) => redirect(`/fila${new URL(request.url).search}`) },
      { path: 'referencias', loader: para('/descobrir/biblioteca') },
      { path: 'projetos', loader: para('/canais') },
      { path: 'projetos/novo', loader: para('/canais') },
      // Projeto com etapas: o pai carrega o projeto e mostra as abas.
      {
        path: 'projetos/:id',
        element: <LayoutProjeto />,
        handle: meta({ migalha: 'Projetos', projeto: true }),
        children: [
          { index: true, id: 'detalhe-projeto', loader: abrir_projeto },
          { path: 'episodios', id: 'aba-episodios', element: <AbaEpisodios />, handle: meta({ migalha: 'Episódios' }) },
          { path: 'personagens', id: 'aba-personagens', element: <EtapaPersonagens />, handle: meta({ migalha: 'Personagens' }) },
          { path: 'plano', id: 'aba-plano', element: <AbaPlano />, handle: meta({ migalha: 'Plano da história' }) },
          { path: 'videos', id: 'aba-videos', element: <AbaVideos />, handle: meta({ migalha: 'Vídeos finais' }) },
          { path: 'configuracoes', id: 'aba-configuracoes', element: <AbaConfiguracoes />, handle: meta({ migalha: 'Configurações' }) },
          { path: 'episodios/:n', id: 'editar-episodio', element: <EditarEpisodio />, handle: meta({ migalha: 'Episódio' }) },
          // Rotas antigas das etapas.
          { path: 'roteiro', loader: para_projeto('plano') },
          { path: 'montagem', loader: para_projeto('videos') },
          { path: 'cenas', loader: para_projeto('episodios') },
          { path: 'voz', loader: para_projeto('episodios') },
          { path: 'render', loader: para_projeto('episodios') },
        ],
      },
      // Qualquer URL desconhecida volta ao Início.
      { path: '*', loader: para('/inicio') },
    ] satisfies RouteObject[]).map((r) => ({ errorElement: <ErroRota />, ...r })),
  },
]

export const router = createHashRouter(rotas)
