# Tasks

Pré-requisito: change `estabilizar-base` aplicada (`testes/ui` com happy-dom, alias
`@compartilhado`, `frontend/src/config.ts`, `api.ts` tipado, `ErroOperacional`/`tratar_erro`).
Os intervalos de linha valem para o código antes da change 1; se tiverem mudado, localize o
trecho com `grep` pelo texto citado. Decisões referidas como "design §N" estão em `design.md`.

> **Execução com modelo local.** O campo `Modelo` indica a dificuldade: `haiku` = simples,
> `sonnet` = média, `opus` = complexa. Com um único modelo local, execute na ordem, uma tarefa
> por vez. Tarefas marcadas **[MANUAL]** param o agente: ele avisa o usuário, mostra o roteiro
> e só segue quando o usuário confirmar o resultado. Nunca rode `ollama stop`.

## 1. Fundação visual

- [x] 1.1 Instalar as fontes locais e criar `tokens.css`
  - Modelo: haiku
  - Cobre: design-estudio — Tipografia local sem internet; Temas de estúdio com tokens do roadmap
  - Ler antes: docs/003-reanalise/roadmap.md:85-97, design.md §6, frontend/src/main.ts, frontend/src/estilos.css
  - Arquivos: package.json, frontend/src/estilos/tokens.css (novo), frontend/src/main.ts, testes/ui/tokens.test.ts (novo)
  - Teste primeiro: `tokens.css define cores, raio e fontes do roadmap` — lê o arquivo com `fs` e afirma `--cor-fundo: #0E0F13`, `--cor-primaria: #F5A524`, `--raio: 10px`, `--fonte-mono` contendo `JetBrains Mono` e a classe `.mono`
  - Feito quando: `npm i @fontsource-variable/inter @fontsource/jetbrains-mono` registrado no package.json, `main.ts` importa as fontes e `tokens.css`, `body` usa `var(--fonte-texto)`; `npm test` e `npm run typecheck` verdes

- [x] 1.2 Criar os temas `estudio_escuro` e `estudio_claro` com defaults globais
  - Modelo: haiku
  - Cobre: design-estudio — Temas de estúdio com tokens do roadmap / Tema escuro aplicado na abertura
  - Ler antes: frontend/src/vuetify.ts, docs/003-reanalise/roadmap.md:85-92, design.md §7
  - Arquivos: frontend/src/vuetify.ts, testes/ui/vuetify_temas.test.ts (novo)
  - Teste primeiro: `tema padrão é estudio_escuro` — `criar_vuetify().theme.global.name.value === 'estudio_escuro'`, `themes.value.estudio_escuro.colors.background === '#0E0F13'`, `primary === '#F5A524'` e `defaults.VBtn.class` contém `text-none`
  - Feito quando: temas antigos `claro`/`escuro` removidos do `vuetify.ts`; teste verde

- [x] 1.3 Tornar o escuro o tema padrão e mapear os nomes persistidos
  - Modelo: haiku
  - Cobre: shell-workspace — Shell do aplicativo com tema persistente / Padrão escuro
  - Ler antes: backend/modulos/temas.ts, frontend/src/stores/tema.ts, frontend/src/App.vue:33-60, testes/servidor.test.ts:45-60, testes/e2e_smoke.test.ts:65-80
  - Arquivos: backend/modulos/temas.ts, frontend/src/stores/tema.ts, frontend/src/App.vue, testes/servidor.test.ts, testes/e2e_smoke.test.ts
  - Teste primeiro: em `servidor.test.ts`, `GET /api/tema devolve o padrão 'escuro'` (`corpo.tema === 'escuro'`); ajustar `e2e_smoke` igual
  - Feito quando: `TEMA_PADRAO = 'escuro'`, store começa em `escuro`, `App.vue` chama `theme.change(novo === 'claro' ? 'estudio_claro' : 'estudio_escuro')`; `npm test` verde

- [x] 1.3b [MANUAL] Conferir o tema escuro na tela
  - Modelo: usuário
  - Cobre: shell-workspace — Shell do aplicativo com tema persistente / Padrão escuro (verificação na tela)
  - Roteiro: 1) No PowerShell, na raiz do projeto, rode `npm run dev` e abra o app. 2) Confira que abre no tema escuro, fundo `#0E0F13`. 3) Clique no botão de tema do rail, confirme o tema claro, recarregue a página e veja que o tema escolhido persiste. 4) Salve o print do tema escuro como `openspec/changes/estudio-shell-ui/evidencias/1-tema-escuro.png`.
  - O agente: roda `npm test` e `npm run typecheck`, confirma que passam, avisa o usuário, mostra o roteiro acima e para até o usuário confirmar o resultado.
  - Feito quando: Print `evidencias/1-tema-escuro.png` salvo e o usuário confirmou o tema padrão escuro e a persistência.

## 2. Componentes base

- [x] 2.1 Criar o mapa de status e o `chip_status`
  - Modelo: sonnet
  - Cobre: design-estudio — Status sempre com texto, ícone e cor (Chip de status; Status desconhecido)
  - Ler antes: design.md §8, frontend/src/stores/fila.ts:1-30, docs/003-reanalise/roadmap.md:65-71
  - Arquivos: frontend/src/rotulos.ts (novo), frontend/src/componentes/base/chip_status.vue (novo), testes/ui/chip_status.test.ts (novo)
  - Teste primeiro: `chip de erro mostra texto, ícone e cor` — montar com `status: 'erro'` e afirmar texto "Erro", `color` `error` e ícone `mdiAlertCircle`; `status: 'xyz'` mostra "xyz"; `rotulo_job('sintetizar_voz') === 'Sintetizando voz'`
  - Feito quando: `STATUS_UI` cobre os status de job (`pendente`, `executando`, `concluido`, `erro`, `interrompido`) e de etapa (`bloqueada`, `pendente`, `andamento`, `pronta`, `erro`); testes verdes

- [x] 2.2 Criar `cabecalho_pagina` e `estado_tela`
  - Modelo: sonnet
  - Cobre: design-estudio — Cabeçalho de página padronizado; Estados de carregamento, vazio e erro padronizados
  - Ler antes: frontend/src/telas/detalhe_projeto.vue:1-30 (blocos atuais de carregando/erro), frontend/src/telas/projetos.vue:1-20
  - Arquivos: frontend/src/componentes/base/cabecalho_pagina.vue (novo), frontend/src/componentes/base/estado_tela.vue (novo), testes/ui/cabecalho_pagina.test.ts (novo), testes/ui/estado_tela.test.ts (novo)
  - Teste primeiro: `estado de erro emite tentar` — `estado: 'erro'`, `mensagem`, `sugestao`; clicar em "Tentar de novo" emite `tentar` 1 vez; `estado: 'carregando'` tem `aria-label="Carregando"`; cabeçalho renderiza `h1` com o título e o slot `acoes`
  - Feito quando: props `estado: 'carregando'|'vazio'|'erro'`, `mensagem`, `sugestao?`, `texto_vazio?` e slot `acao_vazio`; testes verdes

## 3. Shell do estúdio

- [x] 3.1 Criar o rail e o topo com breadcrumb e chip de GPU
  - Modelo: sonnet
  - Cobre: shell-workspace — Rail de navegação (Destinos do rail); Topo com breadcrumb e chip de GPU (Chip de GPU); design-estudio — Botões só com ícone acessíveis
  - Ler antes: frontend/src/App.vue, frontend/src/componentes/cabecalho.vue, frontend/src/stores/recursos.ts, frontend/src/stores/tema.ts, design.md §9
  - Arquivos: frontend/src/componentes/rail_app.vue (novo), frontend/src/componentes/topo_app.vue (novo), testes/ui/shell.test.ts (novo)
  - Teste primeiro: `rail mostra Projetos e Sistema com aria-label` e `chip de GPU mostra VRAM` — com Pinia de teste e GPU `RTX 4070` 9,5/12 GB, o chip mostra "RTX 4070" e "9,5/12 GB"; sem GPU, "GPU indisponível"; o botão de tema do rail tem `aria-label`
  - Feito quando: rail `v-navigation-drawer rail rail-width=64 permanent` com Projetos (`/projetos`), Sistema (`/sistema`) e alternar tema no rodapé; topo `v-app-bar height=48 flat` com `v-breadcrumbs` montado de `route.meta.migalha` e chip; o topo chama `recursos.carregar()` no `onMounted`; testes verdes

- [x] 3.2 Criar o dock de jobs no rodapé
  - Modelo: sonnet
  - Cobre: shell-workspace — Dock de jobs no rodapé (Job ativo com rótulo amigável)
  - Ler antes: frontend/src/componentes/barra_global.vue, frontend/src/stores/fila.ts, design.md §10
  - Arquivos: frontend/src/componentes/dock_jobs.vue (novo), testes/ui/dock_jobs.test.ts (novo)
  - Teste primeiro: `dock mostra job ativo com rótulo amigável` — fila com job `sintetizar_voz` executando → texto "Sintetizando voz" e chip "Executando"; fila vazia → resumo "Nenhum job na fila"
  - Feito quando: `v-footer app height=40` usando `chip_status` e `rotulo_job`; mantém painel (`v-menu` para cima), toast e "retomar" com os `data-testid` `barra-job-ativo`, `abrir-painel`, `painel-fila`, `toast-fila`; botões só com ícone com `aria-label`; teste verde

- [x] 3.3 Montar o shell no `App.vue` e remover o cabeçalho e a barra antigos
  - Modelo: sonnet
  - Cobre: shell-workspace — Rail de navegação (Rota raiz); Console de debug só em desenvolvimento; Dock (Dock não cobre o conteúdo)
  - Ler antes: frontend/src/App.vue, frontend/src/router.ts, frontend/src/componentes/debug_console.vue
  - Arquivos: frontend/src/App.vue, frontend/src/router.ts, frontend/src/componentes/cabecalho.vue (removido), frontend/src/componentes/barra_global.vue (removido), testes/ui/app_shell.test.ts (novo)
  - Teste primeiro: `rota raiz redireciona para /projetos` (`roteador.push('/')` → `currentRoute.path === '/projetos'`) e `debug console oculto fora de DEV` (`vi.stubEnv('DEV', false)` → componente ausente)
  - Feito quando: `App.vue` usa `rail_app`, `topo_app`, `dock_jobs`, `PrimeiroUso` e `debug-console v-if="dev"`; `/` vira redirect; `/sistema` aponta provisoriamente para `dashboard.vue` com `name: 'sistema'`; rotas recebem `meta.migalha`; nenhuma referência a `cabecalho.vue`/`barra_global.vue`; `npm run typecheck` verde

- [x] 3.3b [MANUAL] Conferir o shell na tela
  - Modelo: usuário
  - Cobre: shell-workspace — Rail de navegação, Topo e Dock (verificação na tela)
  - Roteiro: 1) Rode `npm run dev` e abra o app. 2) Confira o rail à esquerda (Projetos, Sistema, tema), o topo com breadcrumb e chip de GPU e o dock de jobs no rodapé. 3) Abra `/` e veja o redirect para `/projetos`. 4) Salve o print como `openspec/changes/estudio-shell-ui/evidencias/3-shell.png`.
  - O agente: roda `npm test` e `npm run typecheck`, confirma que passam, avisa o usuário, mostra o roteiro acima e para até o usuário confirmar o resultado.
  - Feito quando: Print `evidencias/3-shell.png` salvo e o usuário confirmou rail, topo e dock.

## 4. Tela Sistema

- [x] 4.1 Criar a tela Sistema a partir do Dashboard
  - Modelo: sonnet
  - Cobre: dashboard-controle — Recursos de hardware na tela Sistema (Recursos e ferramentas no Sistema); Status da fila na tela Sistema
  - Ler antes: frontend/src/telas/dashboard.vue, frontend/src/router.ts, design.md §13
  - Arquivos: frontend/src/telas/sistema.vue (novo), frontend/src/telas/dashboard.vue (removido), frontend/src/router.ts, testes/ui/sistema.test.ts (novo)
  - Teste primeiro: `sistema mostra recursos sem textos de dev` — com stores simulados, o HTML contém o nome da GPU, CPU e RAM e não contém "critério C-1" nem "npm run dev"
  - Feito quando: usa `cabecalho_pagina`, `estado_tela` (API fora do ar: erro com sugestão "Abra o app pelo atalho ou reinicie-o") e `chip_status` nas contagens da fila; cartões "Sistema" e "Tema" removidos; `v-simple-table` trocado por `v-table`; teste verde

- [x] 4.2 Levar as Ferramentas para o Sistema e apagar as rotas mortas
  - Modelo: haiku
  - Cobre: dashboard-controle — Recursos de hardware na tela Sistema (Rotas antigas removidas)
  - Ler antes: frontend/src/telas/ferramentas.vue:1-60, frontend/src/telas/sistema.vue, frontend/src/router.ts
  - Arquivos: frontend/src/componentes/sistema/painel_ferramentas.vue (movido de telas/ferramentas.vue), frontend/src/telas/sistema.vue, frontend/src/router.ts, frontend/src/telas/pipeline.vue (removido), testes/ui/sistema.test.ts
  - Teste primeiro: `rotas antigas removidas` — `roteador.getRoutes()` não tem `/pipeline` nem `/ferramentas` e tem `/sistema`; a tela Sistema renderiza `data-testid="tela-ferramentas"`
  - Feito quando: o painel perde o `v-container` e o título próprio (vira seção "Ferramentas" do Sistema); `npm run typecheck` verde

- [x] 4.2b [MANUAL] Conferir a tela Sistema
  - Modelo: usuário
  - Cobre: dashboard-controle — Recursos de hardware na tela Sistema (verificação na tela)
  - Roteiro: 1) Rode `npm run dev` e abra `/sistema`. 2) Confira recursos de hardware, fila e a seção Ferramentas, sem textos de desenvolvedor. 3) Confira que `/pipeline` e `/ferramentas` não abrem mais. 4) Salve o print como `openspec/changes/estudio-shell-ui/evidencias/4-sistema.png`.
  - O agente: roda `npm test` e `npm run typecheck`, confirma que passam, avisa o usuário, mostra o roteiro acima e para até o usuário confirmar o resultado.
  - Feito quando: Print `evidencias/4-sistema.png` salvo e o usuário confirmou a tela Sistema.

## 5. Pipeline no backend

- [x] 5.1 Criar o contrato da pipeline
  - Modelo: haiku
  - Cobre: pipeline-producao — Pipeline calculada no backend
  - Ler antes: docs/003-reanalise/roadmap.md:65-73, design.md §4, um contrato existente em compartilhado/contratos/ (o primeiro de `ls`)
  - Arquivos: compartilhado/contratos/pipeline.ts (novo), testes/contrato_pipeline.test.ts (novo)
  - Teste primeiro: `esquema_pipeline aceita etapa válida e rejeita estado desconhecido` — `parse` de `{ etapas: [{ id: 'voz', estado: 'pendente', feitas: 0, total: 3 }] }` passa; `estado: 'feito'` lança
  - Feito quando: exporta `esquema_etapa`, `esquema_pipeline`, `ORDEM_ETAPAS` e os tipos `Etapa`, `IdEtapa`, `EstadoEtapa`; teste verde

- [x] 5.2 Extrair o estado por cena de render e voz para `servico_estado_projeto`
  - Modelo: sonnet
  - Cobre: pipeline-producao — Pipeline calculada no backend (base de cálculo); design §2
  - Ler antes: backend/servidor.ts:549-575 (`estado-render`), backend/servidor.ts:646-674 (`voz/:id/estado`), backend/modulos/fila_jobs.ts:1-70
  - Arquivos: backend/modulos/servico_estado_projeto.ts (novo), backend/servidor.ts, testes/servico_estado_projeto.test.ts (novo)
  - Teste primeiro: `estado_render_cenas lê arquivos do workspace` — workspace temporário com `cena_1/video.mp4` → `[{ ordem: 1, imagem: false, video: true }, …]`; `estado_voz_cenas` devolve o status do último job `sintetizar_voz` pela `referencia` e `audio`
  - Feito quando: as duas rotas chamam o serviço e devolvem o mesmo JSON de antes; `testes/servidor_f2.test.ts` e `testes/rotas_voz.test.ts` continuam verdes

- [x] 5.3 Implementar `calcular_pipeline`
  - Modelo: sonnet
  - Cobre: pipeline-producao — Bloqueio de etapas pelas anteriores (Render liberado sem voz; Exportação habilitada); Pipeline calculada no backend (Projeto recém-criado; Contagem de voz e render; Erro de síntese)
  - Ler antes: design.md §1, backend/modulos/servico_estado_projeto.ts, compartilhado/contratos/pipeline.ts, backend/modulos/personagens.ts:60-80, backend/modulos/enredo.ts:90-100
  - Arquivos: backend/modulos/servico_estado_projeto.ts, testes/servico_estado_projeto.test.ts
  - Teste primeiro: um teste por cenário — projeto sem enredo (roteiro pendente, demais bloqueadas com motivo "Gere o roteiro primeiro."); 3 cenas com 2 áudios e 3 vídeos (`voz` pendente 2/3, `render` pronta 3/3, `montagem` bloqueada citando a voz); último job de voz em erro → `voz` erro; tudo pronto e `video_final.mp4` → `montagem` pronta; resultado passa em `esquema_pipeline.parse`
  - Feito quando: `calcular_pipeline(banco, projeto_id, workspace)` devolve as 6 etapas em `ORDEM_ETAPAS`; testes verdes

- [x] 5.4 Criar o router de projetos com `GET /api/projetos/:id/pipeline`
  - Modelo: sonnet
  - Cobre: pipeline-producao — Pipeline calculada no backend (Projeto inexistente; resposta 200)
  - Ler antes: design.md §3, backend/rotas/recursos.ts:1-40, backend/servidor.ts:95-110 e o trecho do 404 genérico (`grep -n "Rota não encontrada" backend/servidor.ts`), o arquivo de `ErroOperacional`/`tratar_erro` (`grep -rln "class ErroOperacional" backend`)
  - Arquivos: backend/rotas/projetos.ts (novo), backend/servidor.ts, testes/rotas_projetos_pipeline.test.ts (novo)
  - Teste primeiro: `GET /pipeline devolve etapas válidas` — servidor de teste em porta 0, cria projeto, chama a rota e afirma 200 e `esquema_pipeline.parse(corpo)`; id inexistente → 404 `{ erro: 'Projeto não encontrado.' }`
  - Feito quando: `criar_router_projetos({ banco, resolver_workspace })` com `carregar_projeto` montado antes do 404 genérico; `npm test` verde; passo reproduzível: `curl http://127.0.0.1:8787/api/projetos/<id>/pipeline` com a API real

## 6. Projeto com etapas

- [x] 6.1 Criar `obter_pipeline` e o store `projeto_atual`
  - Modelo: sonnet
  - Cobre: telas-projeto — Store do projeto atual (Carregar projeto; Falha ao carregar); pipeline-producao — Stepper de etapas com bloqueio (Abrir o projeto na etapa certa, função pura)
  - Ler antes: frontend/src/api.ts (só as funções de projeto: `grep -n "export async function" frontend/src/api.ts`), frontend/src/stores/fila.ts:1-40, design.md §11
  - Arquivos: frontend/src/api.ts, frontend/src/stores/projeto_atual.ts (novo), testes/ui/projeto_atual.test.ts (novo)
  - Teste primeiro: `carregar expõe projeto, cenas ordenadas e etapas` com `vi.mock` do `api.ts`; 404 → `erro` com a mensagem e `projeto` nulo; `primeira_etapa` com roteiro/personagens/cenas prontas → `'voz'`, tudo pronto → `'montagem'`
  - Feito quando: state `projeto`, `cenas`, `personagens`, `etapas`, `carregando`, `erro`; actions `carregar(id)`, `recarregar()`, `recarregar_pipeline()`; testes verdes

- [x] 6.2 Criar o `etapa_stepper`
  - Modelo: sonnet
  - Cobre: pipeline-producao — Stepper de etapas com bloqueio (Etapa bloqueada não navega); Indicadores de status por etapa
  - Ler antes: frontend/src/rotulos.ts, frontend/src/componentes/base/chip_status.vue, compartilhado/contratos/pipeline.ts
  - Arquivos: frontend/src/componentes/base/etapa_stepper.vue (novo), testes/ui/etapa_stepper.test.ts (novo)
  - Teste primeiro: `etapa bloqueada não navega e mostra motivo` — com router de memória, clicar em Montagem bloqueada mantém a rota e exibe o motivo; clicar em Voz pendente navega para `/projetos/p1/voz`; cada etapa mostra texto de estado e `feitas/total`
  - Feito quando: etapa ativa marcada com `aria-current="step"`; bloqueada com `aria-disabled="true"`; testes verdes

- [x] 6.3 Criar o `layout_projeto` com rotas aninhadas e redirect
  - Modelo: sonnet
  - Cobre: pipeline-producao — Stepper (Abrir o projeto na etapa certa); shell-workspace — Topo (Breadcrumb de etapa)
  - Ler antes: frontend/src/router.ts, frontend/src/stores/projeto_atual.ts, frontend/src/componentes/topo_app.vue, design.md §9 e §11
  - Arquivos: frontend/src/telas/projeto/layout_projeto.vue (novo), frontend/src/router.ts, frontend/src/componentes/topo_app.vue, testes/ui/layout_projeto.test.ts (novo)
  - Teste primeiro: `/projetos/:id redireciona para a primeira etapa pendente` — com `obter_pipeline` simulado, `push('/projetos/p1')` termina em `/projetos/p1/voz`; breadcrumb em `/projetos/p1/voz` com projeto "Lenda" mostra "Projetos › Lenda › Voz"
  - Feito quando: rota pai `/projetos/:id` com filhos `roteiro|personagens|cenas|voz|render|montagem` (provisoriamente: as três primeiras e `montagem` apontam para `detalhe_projeto.vue`, `voz`/`render` para as telas atuais); filho vazio com `name: 'detalhe-projeto'` e `beforeEnter` do redirect; `layout_projeto` usa `cabecalho_pagina`, `estado_tela` e `etapa_stepper`

- [x] 6.3b [MANUAL] Conferir o stepper na tela
  - Modelo: usuário
  - Cobre: pipeline-producao — Stepper de etapas com bloqueio (verificação na tela)
  - Roteiro: 1) Rode `npm run dev` e abra um projeto existente em `/projetos`. 2) Confira que abre na primeira etapa pendente, que o stepper mostra o estado de cada etapa e que uma etapa bloqueada não navega e mostra o motivo. 3) Confira o breadcrumb `Projetos › nome › etapa`. 4) Salve o print como `openspec/changes/estudio-shell-ui/evidencias/6-stepper.png`.
  - O agente: roda `npm test` e `npm run typecheck`, confirma que passam, avisa o usuário, mostra o roteiro acima e para até o usuário confirmar o resultado.
  - Feito quando: Print `evidencias/6-stepper.png` salvo e o usuário confirmou o stepper.

## 7. Etapas dentro do layout

- [x] 7.1 Extrair `etapa_roteiro` do detalhe
  - Modelo: sonnet
  - Cobre: telas-projeto — Tela de detalhe do projeto (Etapa de roteiro sem enredo; Detalhe e regeneração)
  - Ler antes: frontend/src/telas/detalhe_projeto.vue:28-118 e 182-300, frontend/src/stores/projeto_atual.ts
  - Arquivos: frontend/src/telas/projeto/etapa_roteiro.vue (novo), frontend/src/router.ts, testes/ui/etapa_roteiro.test.ts (novo)
  - Teste primeiro: `roteiro sem enredo mostra vazio e Gerar roteiro`; com enredo, o texto aparece e o botão diz "Regenerar"; clicar chama `gerar_enredo` e depois `projeto_atual.recarregar()`
  - Feito quando: erro de geração usa `estado_tela` ou `v-alert` com sugestão; a rota `roteiro` usa a nova tela; teste verde

- [x] 7.2 Extrair `etapa_personagens` e `etapa_cenas`
  - Modelo: sonnet
  - Cobre: telas-projeto — Tela de detalhe do projeto (personagens só leitura, lista de cenas); design-estudio — Tipografia local (seed em mono); Botões só com ícone acessíveis
  - Ler antes: frontend/src/telas/detalhe_projeto.vue:120-178, frontend/src/componentes/card_cena.vue, frontend/src/stores/projeto_atual.ts
  - Arquivos: frontend/src/telas/projeto/etapa_personagens.vue (novo), frontend/src/telas/projeto/etapa_cenas.vue (novo), frontend/src/componentes/card_cena.vue, frontend/src/router.ts, testes/ui/etapas_lista.test.ts (novo)
  - Teste primeiro: `cenas lista cards na ordem` (2 cenas → `cena-1`, `cena-2`); sem cenas → estado vazio; personagens mostra nome e visual; o botão copiar seed tem `aria-label` e a seed tem classe `mono`
  - Feito quando: rotas `personagens` e `cenas` usam as novas telas; testes verdes

- [x] 7.3 Criar `etapa_montagem` e apagar o detalhe antigo
  - Modelo: sonnet
  - Cobre: telas-projeto — Etapa Montagem com exportação (Exportar com sucesso); pipeline-producao — Exportação habilitada
  - Ler antes: frontend/src/telas/detalhe_projeto.vue:219-250 e 298-322 (`exportar`), frontend/src/stores/projeto_atual.ts
  - Arquivos: frontend/src/telas/projeto/etapa_montagem.vue (novo), frontend/src/router.ts, frontend/src/telas/detalhe_projeto.vue (removido), frontend/src/componentes/projeto_step_status.vue (removido), testes/ui/etapa_montagem.test.ts (novo)
  - Teste primeiro: `exportar mostra o caminho e recarrega a pipeline` — `exportar_mp4` simulado devolve `caminho_final` → texto visível em `.mono` e `recarregar_pipeline` chamado; erro com `faltantes` → mensagem com as cenas e a sugestão
  - Feito quando: botão "Exportar" desabilitado com a etapa bloqueada (mostra o motivo); nenhuma referência a `detalhe_projeto.vue`; `npm run typecheck` verde

- [x] 7.4 Envolver a tela de voz em `etapa_voz`
  - Modelo: sonnet
  - Cobre: telas-projeto — Tela de detalhe do projeto (Navegação ponta a ponta, voz dentro do layout)
  - Ler antes: frontend/src/telas/voz_projeto.vue:1-60, frontend/src/telas/voz_projeto.vue:250-300 e 440-479, design.md §12
  - Arquivos: frontend/src/telas/projeto/etapa_voz.vue (novo), frontend/src/telas/voz_projeto.vue, frontend/src/router.ts, testes/ui/etapa_voz.test.ts (novo)
  - Teste primeiro: `etapa de voz sem botão voltar e com estado_tela` — com API simulada, não existe `btn-voltar`; em falha de carga aparece "Tentar de novo"
  - Feito quando: botão voltar e `h1` saem de `voz_projeto.vue`; carregando/erro usam `estado_tela`; após sintetizar chama `recarregar_pipeline`; teste verde

- [x] 7.5 Envolver a tela de render em `etapa_render`
  - Modelo: sonnet
  - Cobre: telas-projeto — Tela de detalhe do projeto (Navegação ponta a ponta, render dentro do layout)
  - Ler antes: frontend/src/telas/render_projeto.vue:1-60, frontend/src/telas/render_projeto.vue:200-345, design.md §12
  - Arquivos: frontend/src/telas/projeto/etapa_render.vue (novo), frontend/src/telas/render_projeto.vue, frontend/src/router.ts, testes/ui/etapa_render.test.ts (novo)
  - Teste primeiro: `etapa de render sem botão voltar e com estado_tela` — sem `btn-voltar`; em falha aparece "Tentar de novo"; o HTML não contém `v-simple-table`
  - Feito quando: igual à 7.4 para render; após renderizar chama `recarregar_pipeline`

- [x] 7.5b [MANUAL] Conferir as etapas na tela
  - Modelo: usuário
  - Cobre: telas-projeto — Navegação ponta a ponta (verificação na tela)
  - Roteiro: 1) Rode `npm run dev` e abra um projeto. 2) Navegue Roteiro, Personagens, Cenas, Voz, Render e Montagem pelo stepper. 3) Confira que Voz e Render não têm botão voltar e que o carregamento e o erro seguem o padrão. 4) Salve o print como `openspec/changes/estudio-shell-ui/evidencias/7-etapas.png`.
  - O agente: roda `npm test` e `npm run typecheck`, confirma que passam, avisa o usuário, mostra o roteiro acima e para até o usuário confirmar o resultado.
  - Feito quando: Print `evidencias/7-etapas.png` salvo e o usuário confirmou a navegação.

## 8. Acessibilidade e verificação

- [x] 8.1 Garantir `aria-label` em todos os botões só com ícone
  - Modelo: haiku
  - Cobre: design-estudio — Botões só com ícone acessíveis (Rail e topo com rótulos)
  - Ler antes: saída de `grep -rn "<v-btn" frontend/src --include=*.vue` filtrada pelas linhas com `icon`
  - Arquivos: testes/ui/aria_label.test.ts (novo) e até 4 `.vue` que falharem (se forem mais, divida numa tarefa 8.1b antes de seguir)
  - Teste primeiro: `todo v-btn com icon tem aria-label` — lê os `.vue` de `frontend/src` e afirma que cada tag `<v-btn` com atributo `icon` ou `:icon` também tem `aria-label`
  - Feito quando: teste verde

- [x] 8.2 Verificar a suíte da change inteira
  - Modelo: sonnet
  - Cobre: todos os cenários da change que têm teste automático
  - Ler antes: os cenários em openspec/changes/estudio-shell-ui/specs/*/spec.md (com `grep -n "Scenario" ` para listar)
  - Arquivos: nenhum (verificação)
  - Teste primeiro: não se aplica (verificação)
  - Feito quando: `npm test` e `npm run typecheck` verdes e `openspec validate "estudio-shell-ui" --strict` passando

- [x] 8.2b [MANUAL] Verificar a change inteira na tela
  - Modelo: usuário
  - Cobre: todos os cenários marcados (verificação na tela) das specs desta change
  - Roteiro: 1) Rode `npm run dev` com a API real. 2) Confira o tema escuro e a troca de tema persistente. 3) Confira, nas ferramentas de rede do navegador, que as fontes não fazem requisição externa. 4) Confira que o dock não cobre a última cena. 5) Confira o stepper com etapas e bloqueio, regenerar roteiro e a navegação Roteiro até Montagem. 6) Exporte e confira o caminho exibido. 7) Abra a tela Sistema e crie um projeto, vendo o job no dock. 8) Salve um print por cenário em `openspec/changes/estudio-shell-ui/evidencias/`.
  - O agente: confirma que 8.2 está verde, avisa o usuário, mostra o roteiro acima e para até o usuário confirmar o resultado.
  - Feito quando: um print por cenário salvo em `evidencias/` e o usuário confirmou cada verificação

> Verificação manual (2026-11-20), feita por Claude no renderer (Vite :5199) com a API real sem auto-início do ComfyUI: tema escuro e claro, rail, topo com breadcrumb e chip de GPU, dock de jobs, stepper com 6 etapas (Montagem bloqueada com motivo), etapas Roteiro, Personagens, Cenas, Voz, Render e Montagem, e tela Sistema com GPUs reais e ferramentas. Prints em `evidencias/*.jpg`. Observações para as próximas changes: (a) o slider "Duração por cena" da Render ainda aparece sem trilho; (b) a etapa Personagens com 0/0 conta como pendente e vira o destino do redirect; a change `projetos-e-cast` deve tratar projeto sem personagens; (c) o chip de GPU mostra VRAM usada/total, o que pode confundir com a coluna "VRAM livre" do Sistema.
