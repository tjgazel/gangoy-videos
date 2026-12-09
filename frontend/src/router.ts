// F0 · T-1 · Rotas do app. Hash history: funciona com file:// no build empacotado.
// F1 · T-6 · Rotas de projetos (C-6): /projetos (lista) e /projetos/novo (formulário).
// /projetos/:id (detalhe) é adicionado em T-7.
import { createRouter, createWebHashHistory } from 'vue-router'
import Sistema from './telas/sistema.vue'
import Jobs from './telas/jobs.vue'
import Configuracoes from './telas/configuracoes.vue'
import Projetos from './telas/projetos.vue'
import Referencias from './telas/referencias.vue'
import NovoProjeto from './telas/novo_projeto.vue'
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

export const roteador = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/projetos' },
    { path: '/sistema', name: 'sistema', component: Sistema, meta: { migalha: 'Sistema' } },
    { path: '/jobs', name: 'jobs', component: Jobs, meta: { migalha: 'Jobs' } },
    { path: '/configuracoes', name: 'configuracoes', component: Configuracoes, meta: { migalha: 'Configurações' } },
    { path: '/projetos', name: 'projetos', component: Projetos, meta: { migalha: 'Projetos' } },
    { path: '/referencias', name: 'referencias', component: Referencias, meta: { migalha: 'Referências' } },
    {
      path: '/projetos/novo',
      name: 'novo-projeto',
      component: NovoProjeto,
      meta: { migalha: ['Projetos', 'Novo projeto'] },
    },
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
