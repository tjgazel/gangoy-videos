# Tasks

Regra de cada porte (veja D8: componentes comuns primeiro, telas finas): o teste novo em `testes/web/` vem primeiro e reproduz os casos e as afirmações do teste Vue indicado; depois vem a tela em `frontend/web/` com o mapa do D5. Todas cobrem "Porte sem mudança de comportamento" (ui-estudio), além do que cada uma cita. Arquivos gerados pelo shadcn contam como um item só (D3).

## 1. Fundação

- [x] 1.1 Dependências e projeto `web` do Vitest (D1, D2, D6): instalar `react`, `react-dom`, `react-router`, `zustand`, `@vitejs/plugin-react`, `@types/react`, `@types/react-dom`, `@testing-library/react`, `@testing-library/user-event` e `@testing-library/jest-dom`; criar o projeto `web` (happy-dom, `testes/web/**/*.test.tsx`) e o alias `~`. Teste primeiro: `testes/web/fumaca.test.tsx` monta um componente React com um matcher do jest-dom. Arquivos: `package.json`, `package-lock.json`, `vitest.config.ts`, `tsconfig.web.json` e `testes/web/setup.ts`. Critério: `npm test` e `npm run typecheck` passam. Cobre "As duas suítes rodam juntas".
- [x] 1.2 Entrada React e tema (D1, D4): plugin React com `include` em `frontend/web`, entrada `frontend/react.html` → `frontend/web/main.tsx` e `frontend/web/estilos/tema.css` (Tailwind completo e as variáveis do `estudio.css`). Teste primeiro: `testes/web/tema.test.tsx` confere as variáveis do `:root` e do `:root.claro` e que não há `important` nem `.estudio`. Arquivos: `electron.vite.config.ts`, `frontend/react.html`, `frontend/web/main.tsx`, `frontend/web/estilos/tema.css` e o teste. Critério: `npm run dev` serve `localhost:5173/react.html` e o app Vue continua em `/`.
- [x] 1.3 Testes por área (D9): mover os testes do servidor soltos em `testes/` para `testes/backend/<área>/` e os testes web para `testes/web/<área>/`, ajustando os caminhos relativos; auxiliares em `testes/apoio/`. É mecânica, por isso passa de 5 arquivos. Critério: a suíte tem a mesma contagem de testes antes e depois, e o typecheck passa.

## 2. Kit

- [x] 2.1 shadcn/ui base (D3): `components.json` temporário, `frontend/web/lib/utils.ts`, e button, card, badge, input, label, textarea e alert. Teste primeiro: `testes/web/kit_base.test.tsx` (casos de `kit_base`). Critério: o teste passa e os imports apontam para `~/lib/utils`.
- [x] 2.2 shadcn/ui interativos (D3): dialog, select, switch, tabs, tooltip, separator, avatar, skeleton, sheet e sidebar. Teste primeiro: `testes/web/kit_interativo.test.tsx` (casos de `kit_interativo`).
- [x] 2.3 shadcn/ui extras e ícones (D3, D5): table, dropdown-menu, progress, checkbox, radio-group, scroll-area, slider, collapsible, toggle-group, popover, sonner e `frontend/web/lib/icones.ts` (mapa `mdi-*` → Lucide usado nas telas). Teste primeiro: `testes/web/kit_extras.test.tsx` abre um DropdownMenu, marca um RadioGroup e mostra um toast.
- [x] 2.4 Componentes comuns A: `barra_etapas`, `cabecalho_pagina` e `chip_status` em `frontend/web/componentes/comum/`. Teste primeiro: `testes/web/base_a.test.tsx` (casos de `barra_etapas`, `cabecalho_pagina` e `chip_status`).
- [x] 2.5 Componentes comuns B (em `componentes/comum/`): `estado_tela`, `previa_midia` e `progresso_job`. Teste primeiro: `testes/web/base_b.test.tsx` (casos de `estado_tela`, `previa_midia`, `previa_midia_audio` e `progresso_job`).

- [x] 2.6 Componentes comuns e hooks (D8): em `componentes/comum/`, `alerta_erro`, `dialogo_confirmar`, `campo_formulario` e `campo_arquivo`; em `hooks/`, `use_carregar`, `use_jobs_de` e `use_confirmar`. Teste primeiro: `testes/web/comum.test.tsx` (alerta mostra a mensagem, confirmação resolve verdadeiro ou falso, campo liga rótulo e erro por `aria-describedby`, `use_carregar` cancela a requisição ao desmontar, `use_jobs_de` filtra os jobs da entidade). Depende da 3.2 para o `use_jobs_de`.

## 3. Estado e shell

- [x] 3.1 Stores simples em Zustand (D2): `tema`, `recursos`, `projetos` e `canais` em `frontend/web/stores/`. Teste primeiro: `testes/web/stores.test.tsx` (casos de `store_canais` e a classe `claro` no `<html>`). Cobre "Tema persiste entre sessões" (parte automatizável).
- [x] 3.2 Stores `fila` (EventSource única, D7) e `projeto_atual`. Teste primeiro: `testes/web/store_fila.test.tsx` (casos de `store_fila` e `fila_token`) e `testes/web/projeto_atual.test.tsx` (casos de `projeto_atual`, `projeto_atual_cenas` e `projeto_atual_imagem`).
- [x] 3.3 Roteador e barra lateral (D2): `router.tsx` com as mesmas rotas e redirecionamentos, `App.tsx` e `componentes/barra_lateral.tsx`. Teste primeiro: `testes/web/rotas.test.tsx` (casos de `rotas` e `painel_rotas`) e `testes/web/barra_lateral.test.tsx`. Cobre "Rotas e redirecionamentos mantidos".
- [x] 3.4 Topo e fila global: `topo_app`, `dock_jobs`, `gaveta_fila` e `debug_console`. Teste primeiro: `testes/web/shell.test.tsx` (casos de `app_shell`, `shell`, `topo_app_canal`, `dock_jobs`, `gaveta_fila` e `debug_console`). Cobre "Tela montada sem lixo nem erro".

## 4. Telas gerais

- [x] 4.1 Início e Canais: `telas/inicio.tsx`, `telas/canais.tsx`, `componentes/canal/card_canal.tsx` e `dialogo_novo_canal.tsx`. Teste primeiro: `testes/web/inicio_canais.test.tsx` (casos de `inicio` e `canais`).
- [x] 4.2 Canal, parte 1: `telas/canal/layout_canal.tsx`, `visao_geral.tsx` e `identidade.tsx`. Teste primeiro: `testes/web/canal_identidade.test.tsx` (casos de `canal_identidade`).
- [x] 4.3 Canal, parte 2: `telas/canal/series.tsx`, `componentes/canal/card_serie.tsx` e `telas/canal/referencias_canal.tsx`. Teste primeiro: `testes/web/canal_abas.test.tsx` (casos de `canal_series` e `canal_referencias`).
- [x] 4.4 Descobrir: `telas/referencias.tsx` e `componentes/referencias/ficha_referencia.tsx`. Teste primeiro: `testes/web/referencias.test.tsx` (casos de `referencias` e `ficha_referencia`).
- [x] 4.5 Fila e GPU: `telas/jobs.tsx`, dividida em subcomponentes se passar de uns 300 linhas. Teste primeiro: `testes/web/tela_jobs.test.tsx` (casos de `tela_jobs`).
- [x] 4.6 Modelos: `telas/modelos.tsx`, `secao_modelos`, `seletor_resolucao_ltx` e `pacote_movimento`. Teste primeiro: `testes/web/modelos.test.tsx` (casos de `secao_modelos`, `fila_modelos`, `seletor_resolucao_ltx` e `pacote_movimento`).
- [x] 4.7 Sistema, parte 1: `telas/sistema.tsx` (com a tabela `tabela-gpus`) e `componentes/sistema/painel_ferramentas.tsx`. Teste primeiro: `testes/web/sistema.test.tsx` (casos de `sistema`, `sistema_progresso`, `painel_ferramentas_gravacao` e `painel_ferramentas_versao`). Cobre "Tabela de GPUs renderiza".
- [x] 4.8 Sistema, parte 2: `secao_workspace`, `seletor_gpu_comfyui` e `seletor_gpu_voz`. Teste primeiro: `testes/web/sistema_secoes.test.tsx` (casos de `secao_workspace`, `seletor_gpu_comfyui` e `seletor_gpu_voz`).
- [x] 4.9 Configurações e Primeiro uso: `telas/configuracoes.tsx`, `componentes/configuracoes/cartao_provedor.tsx` e `telas/primeiro_uso.tsx`. Teste primeiro: `testes/web/configuracoes.test.tsx` (casos de `configuracoes`, `cartao_provedor` e `primeiro_uso`).

## 5. Vozes

- [x] 5.1 `componentes/voz/seletor_voz.tsx`. Teste primeiro: `testes/web/seletor_voz.test.tsx` (casos de `seletor_voz`, `seletor_voz_continuidade`, `seletor_voz_excluir` e `seletor_voz_provedor`).
- [x] 5.2 `criar_voz.tsx` e `gerenciar_vozes.tsx`. Teste primeiro: `testes/web/vozes.test.tsx` (casos de `criar_voz` e `gerenciar_vozes`).
- [x] 5.3 `voz_config.tsx`. Teste primeiro: `testes/web/voz_config.test.tsx` (casos de `voz_config`, `vozes_padrao_aviso` e `voz_api_provedores`).

## 6. Série

- [x] 6.1 Nova série: `telas/novo_projeto.tsx`, `componentes/serie/nova/passo_ideia.tsx`, `passo_tecnica.tsx` e `componentes/serie/cards_visual.tsx`. Teste primeiro: `testes/web/novo_projeto.test.tsx` (casos de `novo_projeto`, `passo_ideia` e `passo_tecnica`).
- [x] 6.2 Layout e Episódios: `telas/projeto/layout_projeto.tsx`, `aba_episodios.tsx`, `componentes/projeto/kanban_episodios.tsx` e `card_episodio_kanban.tsx`. Teste primeiro: `testes/web/episodios.test.tsx` (casos de `layout_projeto`, `aba_episodios`, `kanban_episodios` e `card_episodio_kanban`).
- [x] 6.3 Plano: `telas/projeto/aba_plano.tsx` (dividida em subcomponentes), `plano_roteiro.tsx`, `dialogo_replanejar.tsx` e `lista_fatos.tsx`. Teste primeiro: `testes/web/plano.test.tsx` (casos de `aba_plano`, `plano_roteiro` e `lista_fatos`).
- [x] 6.4 Personagens: `telas/projeto/etapa_personagens.tsx` e `card_personagem.tsx` (o `cards_visual` foi para a 6.1 e o `campo_bilingue`, que vira comum, para a 6.8). Teste primeiro: `testes/web/personagens.test.tsx` (casos de `etapa_personagens`, `etapas_lista`, `card_personagem`, `cards_visual` e `campo_bilingue`).
- [x] 6.5 Diálogo de IA e avisos: `dialogo_pedir_ia`, `aviso_sem_ingles`, `aviso_sem_voz` e `aviso_pronuncia`. Teste primeiro: `testes/web/avisos.test.tsx` (casos de `dialogo_pedir_ia`, `aviso_sem_ingles`, `aviso_sem_voz` e `pronuncia_cena`).
- [x] 6.6 Vídeos e Configurações da série: `aba_videos.tsx`, `aba_configuracoes.tsx` e `avancado_configuracoes.tsx`. Teste primeiro: `testes/web/abas_serie.test.tsx` (casos de `aba_videos` e `aba_configuracoes`).
- [x] 6.7 Episódio, parte 1: `telas/projeto/editar_episodio.tsx`, `cabecalho_episodio.tsx`, `dados_episodio.tsx` e `memoria_episodio.tsx`. Teste primeiro: `testes/web/episodio.test.tsx` (casos de `editar_episodio`, `cabecalho_episodio`, `dados_episodio` e `memoria_episodio`).
- [x] 6.8 Episódio, parte 2: `card_cena_edicao`, `midia_cena`, `avancado_cena`, `selecao_imagem` e `componentes/comum/campo_bilingue`. Teste primeiro: `testes/web/cena.test.tsx` (casos de `card_cena_edicao`, `midia_cena` e `selecao_imagem`).
- [x] 6.9 Episódio, parte 3: `final_episodio`, `player_episodio` e `montagem/montagem_timeline`. Teste primeiro: `testes/web/final.test.tsx` (casos de `final_episodio`, `player_episodio` e `montagem_timeline`).
- [x] 6.11 Consolidação dos comuns (D8): juntar em `componentes/comum` os padrões que se repetiram no porte (campo de seleção com rótulo e dica, avatar do canal, estado vazio, abas de navegação, seção recolhível, progresso indeterminado), trocar classes soltas e wrappers pelas variantes do `Alert` e pelas props novas do `AlertaErro` e do `DialogoConfirmar`, e dividir os arquivos acima de ~200 linhas. É uma refatoração que passa de 5 arquivos. Critério: a suíte web passa sem mudar o que os testes afirmam, e o typecheck passa.
- [x] 6.10 Verificação na tela em `localhost:5173/react.html`, com o app em dev: cenários "Fluxo de série no app portado" e "Convivência visual", nos dois temas. Anotar no `design.md` o que precisar de ajuste e corrigir antes da troca.

- [x] 6.12 Correções da revisão (D7): `errorElement` na rota raiz (erro de tela dentro do shell) e rota `*` para `/inicio`; corridas em `stores/canais.abrir` (+ `layout_canal`), `stores/fila.aplicar` (mesclar, sem perder `status`) e `stores/fila.carregar` (foto antiga não sobrescreve evento mais novo), `use_pedir_ia` (casar pelo `job_id`) e `projeto_atual.carregar` (zerar dados do projeto anterior ao trocar). Teste primeiro: um caso por defeito nos testes da área. Critério: suíte web e typecheck passam.
## 7. Troca

- [x] 7.1 Troca das pastas (D1): `frontend/web/` → `frontend/src/` (apagando os `.vue`, `main.ts`, `router.ts`, `vuetify.ts`, `App.vue` e os stores Pinia), `~/` → `@/`, `testes/web/` → `testes/ui/`, mantendo as pastas por área (D9) (apagando os testes Vue já portados, `montar.ts`, `vue.d.ts`, `vuetify_temas`, `telas_sem_vuetify`, `estudio_tema` e `fumaca_infra`, substituído pelo `fumaca` da 1.1), `index.html` → `main.tsx` e remoção de `react.html`. Os testes de módulos sem Vue (`api_*`, `kanban_coluna`, `ordem_vozes`, `previa_voz_texto`) ficam como estão; `aria_label` e `tokens`, que varrem arquivos `.vue`, passam a varrer `.tsx`. É mecânica, por isso passa de 5 arquivos. Critério: `npm test` passa.
- [x] 7.2 Remover dependências (D2): `vue`, `vuetify`, `pinia`, `vue-router`, `reka-ui`, `@vue/test-utils`, `@vitejs/plugin-vue`, `@lucide/vue`, `@vueuse/core` e `vue-tsc`; o typecheck do web passa a `tsc -p tsconfig.web.json`. Teste primeiro: `testes/ui/sem_vue.test.tsx`. Arquivos: `package.json`, `package-lock.json`, `tsconfig.web.json` e o teste. Cobre "Tela nova sem Vuetify".
- [x] 7.3 Configurações finais: `electron.vite.config.ts` sem o plugin Vue e com uma só entrada, `vitest.config.ts` com o projeto `ui` em `.tsx` e `components.json` definitivo (`@/`). Critério: `npm test`, `npm run typecheck` e `npm run build` passam.
- [x] 7.4 Limpeza de obsoletos (pedido do usuário): apagar tudo o que o porte deixou sem uso, inclusive testes. (a) Testes Vue de `testes/ui/` já portados, os de stores Pinia (`projeto_atual*`, `store_*`, `painel_rotas`, `fila_modelos`), `tokens`/`vuetify_temas` (reescritos para `.tsx` se ainda valerem) e `testes/backend/contratos/classes_vuetify.test.ts`. (b) Os testes de módulos sem Vue que continuam valendo (`api_*`, `fila_token`, `kanban_coluna`, `ordem_vozes`, `previa_voz_texto`, `voz_api_provedores`) vão para `testes/ui/<área>/` (D9). (c) Duplicados que a troca resolve, como `componentes/episodio/tela/estado_episodio.ts` contra o `estado_episodio.ts` antigo: fica um só. (d) Um script em `scripts/` lista os arquivos de `frontend/src/` que nenhuma entrada alcança pelo grafo de imports (resolvendo os aliases) os testes que importam arquivo inexistente e as dependências do `package.json` que nenhum código, config ou script usa (pedido do usuário: nenhuma dependência sem uso); tudo o que ele apontar é apagado ou justificado. Critério: o script não aponta nada, `npm test`, `npm run typecheck` e `npm run build` passam.
- [x] 7.5 Verificação final (depois da 7.4): suíte completa, script de órfãos sem apontamentos, typecheck, build e `graphify update .`. Depois, na tela com `npm run dev`, os cenários "Convivência visual", "Fluxo de série no app portado", "Tema persiste entre sessões" e "Painel no app real".

## Workflow follow-up

- Arquivar a change com `/opsx:archive`.
- Em seguida, propor a `narracao-primeiro` (narração, tempo por palavra, linha do tempo no Remotion, legenda palavra a palavra, volume e Estúdio do episódio).
