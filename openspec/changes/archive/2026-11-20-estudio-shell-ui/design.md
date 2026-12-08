# Design

## Context

Motivação no proposal. Decisões compartilhadas (rotas, nomes, tokens, formato da pipeline)
estão em `docs/003-reanalise/roadmap.md` §2, §4, §5 e §7 e não são redecididas aqui. Esta
change supõe a change 1 aplicada: `testes/ui` com happy-dom e `@vue/test-utils`, alias
`@compartilhado`, `frontend/src/config.ts`, `api.ts` tipado, `ErroOperacional` e
`tratar_erro`. Se o `api.ts` da change 1 já trouxer `obter_estado_voz` tipado, as etapas usam
ele; caso contrário, a tarefa 4.1 confere e usa o que existir.

Hoje `servidor.ts:549-674` calcula estado-render (arquivos `imagem.png`/`video.mp4` e
`video_final.mp4`) e estado-voz (último job `sintetizar_voz` por `referencia` + `audio.wav`)
direto nas rotas. Jobs de enredo e render ainda não gravam `referencia` (change 3).

## Goals / Non-Goals

**Goals:** um único cálculo de pipeline no backend reutilizado pelas rotas antigas; shell e
etapas navegáveis de ponta a ponta; telas antigas reaproveitadas sem reescrever lógica.

**Non-Goals:** mover as demais rotas de projeto para `rotas/projetos.ts`; mudar o formato
das rotas `estado-render` e `voz/:id/estado`; remover o polling das telas de voz e render
(fica para a change 3).

## Decisions

Decisões locais (não estão no roadmap) marcadas com **[local]**.

1. **Regras de estado da pipeline [local, detalha o §5].**
   - `roteiro`: `pronta` se `projeto.enredo` não é nulo e há cenas; senão `pendente`.
     `andamento`/`erro` só a partir da change 3 (job de enredo sem `referencia`).
   - `personagens`: bloqueada sem roteiro; `pronta` com ≥1 personagem; senão `pendente`.
     `feitas = total = nº de personagens`.
   - `cenas`: bloqueada sem roteiro; `pronta` se `listar_cenas` > 0. `feitas/total` =
     cenas no banco / `num_cenas`.
   - `voz`: bloqueada sem cenas. `feitas` = cenas com `audio.wav`. `andamento` se algum
     job `sintetizar_voz` com `referencia` `voz:<id>:*` está `pendente`/`executando`;
     senão `erro` se o último job de alguma cena terminou em `erro`; senão `pronta` se
     `feitas == total`; senão `pendente`. Cobertura parcial sem job ativo é `pendente`.
   - `render`: bloqueada sem cenas; `feitas` = cenas com `video.mp4`; `pronta` se todas;
     senão `pendente` (sem `andamento`/`erro` até a change 3).
   - `montagem`: bloqueada se `render` ou `voz` não estão prontas; `pronta` se
     `video_final.mp4` existe; senão `pendente`. `total = 1`.
   - Motivos fixos em pt-BR: "Gere o roteiro primeiro.", "Gere as cenas primeiro.",
     "Renderize todas as cenas e sintetize a voz primeiro." (cita o que falta).
2. **`servico_estado_projeto.ts` expõe também `estado_render_cenas` e `estado_voz_cenas`
   [local].** As rotas `estado-render` e `voz/:id/estado` passam a chamá-los (mesmo JSON de
   hoje), e `calcular_pipeline` os reutiliza. Alternativa descartada: duplicar a checagem
   de arquivos (já está repetida 6 vezes, diagnóstico §4.7).
3. **Router `rotas/projetos.ts` [local, detalha o §4].** Exporta `criar_router_projetos(deps)`
   com `deps = { banco, resolver_workspace }`; `carregar_projeto` busca o projeto, guarda em
   `res.locals.projeto` e, se não existir, lança `ErroOperacional` 404 tratado por
   `tratar_erro`. Montado em `servidor.ts` antes do 404 genérico. Só a rota `pipeline` entra.
4. **Contrato** `compartilhado/contratos/pipeline.ts`: `esquema_etapa` e `esquema_pipeline`
   (zod `.strict()`), tipos `Etapa`, `IdEtapa`, `EstadoEtapa` via `z.infer`, e a constante
   `ORDEM_ETAPAS`. O teste da rota valida a resposta com `esquema_pipeline.parse`.
5. **Tema [local].** Os nomes persistidos na API continuam `claro`/`escuro`
   (sem migração); o `App.vue` mapeia para `estudio_claro`/`estudio_escuro`.
   `TEMA_PADRAO` passa a `escuro` e o store começa em `escuro`. Os temas antigos `claro` e
   `escuro` saem do `vuetify.ts`.
6. **Fontes [local].** Pacotes npm `@fontsource-variable/inter` e `@fontsource/jetbrains-mono`
   (pesos 400/500), importados em `main.ts`; o Vite empacota os `.woff2` no build, então o app
   funciona offline. Alternativa descartada: copiar `.woff2` para `assets` (atualização manual).
   `tokens.css` define `--fonte-texto`, `--fonte-mono`, cores, `--raio: 10px`, `--grade: 4px`
   e a classe `.mono`.
7. **Defaults do Vuetify:** `VBtn { class: 'text-none', rounded: 'lg' }`, `global.density:
   'compact'`, `VCard { rounded: 'lg', flat: true }`, `VChip { size: 'small' }`; cores
   `background`, `surface`, `surface-variant`, `surface-bright`, `primary`, `secondary`
   (ciano), `success`, `warning`, `error`, `on-surface` com `#E7E9EE` e variável
   `medium-emphasis` ajustada para `#9AA1AE` (contraste).
8. **Mapa de status único [local]** em `frontend/src/rotulos.ts`: `STATUS_UI`
   (status de job e de etapa → `{ texto, cor, icone }`) e `rotulo_job(nome)`
   (`gerar_enredo` → "Gerando roteiro", `sintetizar_voz` → "Sintetizando voz",
   `render_imagem` → "Gerando imagem", `render_video` → "Gerando vídeo",
   `exportar` → "Exportando vídeo"; outro nome → o próprio). `chip_status`, `etapa_stepper`
   e `dock_jobs` usam esse arquivo.
9. **Breadcrumb [local]:** cada rota declara `meta.migalha` (texto); o topo monta
   "Projetos › <título do projeto_atual> › <migalha da etapa>". Componente
   `componentes/topo_app.vue`; rail em `componentes/rail_app.vue`.
10. **Dock [local]:** `componentes/dock_jobs.vue` herda de `barra_global.vue` o painel da fila,
    o toast e o "retomar", trocando `position: fixed` por `v-footer app height=40`. O painel
    vira `v-menu` aberto para cima.
11. **Layout do projeto:** rota pai `/projetos/:id` com `layout_projeto.vue` (chama
    `projeto_atual.carregar(id)` ao mudar `id`, mostra `cabecalho_pagina` + `etapa_stepper`
    + `<router-view>`). O redirect para a etapa é um `beforeEnter` na rota filha vazia que
    chama `obter_pipeline` e escolhe a primeira etapa nem `pronta` nem `bloqueada`; se todas
    prontas, `montagem`; em falha da API, `roteiro`. A função pura `primeira_etapa(etapas)`
    fica em `stores/projeto_atual.ts` para teste.
12. **Telas de voz e render [local]:** `etapa_voz.vue`/`etapa_render.vue` só envolvem
    `voz_projeto.vue`/`render_projeto.vue`; destas saem o botão "Voltar ao projeto" e o `h1`
    (o layout já mostra título e stepper) e o bloco de carregando/erro passa a usar
    `estado_tela`. Após ações (sintetizar, renderizar) chamam `projeto_atual.recarregar_pipeline()`.
    Os `v-simple-table` e atributos vazados (`render_projeto.vue:83,123,141`) são corrigidos
    pela change 1; se ainda existirem, a tarefa corrige.
13. **Sistema [local]:** `telas/sistema.vue` com duas seções empilhadas: "Recursos e fila"
    (conteúdo do `dashboard.vue` sem os cartões "Sistema" com comandos e "Tema") e
    "Ferramentas" (o `ferramentas.vue` atual movido para `componentes/sistema/painel_ferramentas.vue`).
    Rotas removidas: `/` (vira redirect para `/projetos`), `/pipeline`, `/ferramentas`.

## Risks / Trade-offs

- [A change 1 pode ter mudado as linhas citadas de `servidor.ts` e das telas] → as tarefas
  dizem o trecho a procurar com `grep` além do intervalo de linhas.
- [Telas de voz e render ainda fazem polling de 5 s e o store também recarrega] → aceito
  até a change 3, que troca polling por SSE com `referencia`.
- [`roteiro` nunca mostra `andamento` nesta change] → o botão "Gerar" mostra o próprio
  carregamento; a change 3 completa.
- [Remover `barra_global.vue` muda `data-testid` usados por verificações antigas] → o dock
  mantém `barra-job-ativo`, `abrir-painel`, `painel-fila` e `toast-fila`.

## Migration Plan

Sem migration de banco. O tema salvo como `claro` continua válido. Rollback: reverter a
change; a API antiga segue com as mesmas rotas (só ganha `pipeline`).
