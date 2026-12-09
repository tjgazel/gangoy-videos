// F0 · T-1 · Rotas do app. Hash history: funciona com file:// no build empacotado.
// estudio-base · 3.5 · Rotas do estúdio (D4, D9): /inicio, /canais, /canais/:id/:aba, /descobrir,
// /fila e /modelos. A lista /projetos e /projetos/novo redirecionam para /canais; /projetos/:id continua.
import { createRouter, createWebHashHistory } from 'vue-router'
import Sistema from './telas/sistema.vue'
import Jobs from './telas/jobs.vue'
import Configuracoes from './telas/configuracoes.vue'
import Referencias from './telas/referencias.vue'
import NovoProjeto from './telas/novo_projeto.vue'
import Inicio from './telas/inicio.vue'
import Canais from './telas/canais.vue'
import LayoutCanal from './telas/canal/layout_canal.vue'
import Modelos from './telas/modelos.vue'
import AbaEpisodios from './telas/projeto/aba_episodios.vue'
import AbaPlano from './telas/projeto/aba_plano.vue'
import EtapaPersonagens from './telas/projeto/etapa_personagens.vue'
import AbaVideos from './telas/projeto/aba_videos.vue'
import AbaConfiguracoes from './telas/projeto/aba_configuracoes.vue'
import EditarEpisodio from './telas/projeto/editar_episodio.vue'
import LayoutProjeto from './telas/projeto/layout_projeto.vue'
import { listar_episodios } from './api'

// Texto do breadcrumb do topo (uma migalha ou a lista delas).
declare module 'vue-router' {
  interface RouteMeta {
    migalha?: string | string[]
    // Rota pai de projeto: o topo troca a migalha por o título do projeto_atual.
    projeto?: boolean
  }
}

// Abas do canal (layout_canal.vue); a primeira é o destino padrão.
export const ABAS_CANAL = ['visao-geral', 'series', 'identidade', 'referencias'] as const

export const roteador = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/inicio' },
    { path: '/inicio', name: 'inicio', component: Inicio, meta: { migalha: 'Início' } },
    { path: '/canais', name: 'canais', component: Canais, meta: { migalha: 'Canais' } },
    // O wizard vem antes das abas do canal (rota estática ganha de qualquer forma, mas fica explícito).
    {
      path: '/canais/:id/series/nova',
      name: 'nova-serie',
      component: NovoProjeto,
      meta: { migalha: ['Canais', 'Nova série'] },
    },
    // /canais/:id/:aba? : sem aba ou com aba inválida -> visao-geral.
    { path: '/canais/:id', redirect: (to) => `/canais/${to.params.id}/visao-geral` },
    {
      path: `/canais/:id/:aba(${ABAS_CANAL.join('|')})`,
      name: 'canal',
      component: LayoutCanal,
      meta: { migalha: 'Canais' },
    },
    { path: '/canais/:id/:aba', redirect: (to) => `/canais/${to.params.id}/visao-geral` },
    { path: '/descobrir', name: 'descobrir', component: Referencias, meta: { migalha: 'Descobrir' } },
    { path: '/fila', name: 'fila', component: Jobs, meta: { migalha: 'Fila e GPU' } },
    { path: '/modelos', name: 'modelos', component: Modelos, meta: { migalha: 'Modelos' } },
    { path: '/sistema', name: 'sistema', component: Sistema, meta: { migalha: 'Sistema' } },
    { path: '/configuracoes', name: 'configuracoes', component: Configuracoes, meta: { migalha: 'Configurações' } },
    // Rotas antigas (redirect não deixa a antiga no histórico, como replace).
    { path: '/jobs', redirect: (to) => ({ path: '/fila', query: to.query }) },
    { path: '/referencias', redirect: '/descobrir' },
    { path: '/projetos', redirect: '/canais' },
    { path: '/projetos/novo', redirect: '/canais' },
    // Projeto com etapas (estudio-shell-ui 6.3): o pai carrega o projeto e mostra as abas.
    {
      path: '/projetos/:id',
      component: LayoutProjeto,
      meta: { migalha: 'Projetos', projeto: true },
      children: [
        {
          // Sem aba na URL: sem episódios ou plano não aprovado -> plano; senão episódios.
          path: '',
          name: 'detalhe-projeto',
          component: { render: () => null },
          beforeEnter: async (to) => {
            const id = String(to.params.id)
            let aba = 'episodios'
            try {
              const { plano_aprovado, episodios } = await listar_episodios(id)
              if (episodios.length === 0 || !plano_aprovado) aba = 'plano'
            } catch {
              // API fora do ar: cai em episodios
            }
            return { path: `/projetos/${id}/${aba}`, replace: true }
          },
        },
        // PROVISÓRIO: cada aba ganha o componente próprio nas tarefas 2.4–4.1.
        { path: 'episodios', name: 'aba-episodios', component: AbaEpisodios, meta: { migalha: 'Episódios' } },
        { path: 'personagens', name: 'aba-personagens', component: EtapaPersonagens, meta: { migalha: 'Personagens' } },
        { path: 'plano', name: 'aba-plano', component: AbaPlano, meta: { migalha: 'Plano da história' } },
        { path: 'videos', name: 'aba-videos', component: AbaVideos, meta: { migalha: 'Vídeos finais' } },
        { path: 'configuracoes', name: 'aba-configuracoes', component: AbaConfiguracoes, meta: { migalha: 'Configurações' } },
        { path: 'episodios/:n', name: 'editar-episodio', component: EditarEpisodio, meta: { migalha: 'Episódio' } },
        // Rotas antigas das etapas (redirect não deixa a antiga no histórico, como replace).
        { path: 'roteiro', redirect: (to) => `/projetos/${to.params.id}/plano` },
        { path: 'montagem', redirect: (to) => `/projetos/${to.params.id}/videos` },
        { path: 'cenas', redirect: (to) => `/projetos/${to.params.id}/episodios` },
        { path: 'voz', redirect: (to) => `/projetos/${to.params.id}/episodios` },
        { path: 'render', redirect: (to) => `/projetos/${to.params.id}/episodios` },
      ],
    },
  ],
})
