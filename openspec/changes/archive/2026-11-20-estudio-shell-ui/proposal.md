# Proposal

## Why

O app usa o Vuetify padrão com erros visíveis e não há caminho na tela para Voz, Render e
Exportar (diagnóstico §1 e §3). Esta é a change 2 do roadmap (`docs/003-reanalise/roadmap.md`):
o visual de estúdio e uma navegação que percorre o projeto de ponta a ponta, com etapas que
mostram por que estão bloqueadas. Ela depende da change 1 (`estabilizar-base`).

## What Changes

- Temas `estudio_escuro` (padrão) e `estudio_claro` com os tokens do roadmap §7, defaults
  globais (compact, botão sem caixa alta, raio 10), `estilos/tokens.css`, Inter e JetBrains
  Mono locais. O tema padrão passa a ser escuro.
- Componentes base `cabecalho_pagina`, `estado_tela`, `chip_status` e `etapa_stepper`.
- Shell novo: rail de 64 px (Projetos, Sistema), topo de 48 px com breadcrumb e chip de GPU,
  dock de jobs em `v-footer app`. **BREAKING (UI):** saem `cabecalho.vue`, `barra_global.vue`,
  `pipeline.vue`, `projeto_step_status.vue` e as rotas `/`, `/pipeline`, `/ferramentas`.
- Backend: `servico_estado_projeto.ts` com `calcular_pipeline` e `GET /api/projetos/:id/pipeline`
  num router novo `rotas/projetos.ts`; esquema em `compartilhado/contratos/pipeline.ts`.
- Frontend do projeto: store `projeto_atual`, rotas aninhadas por etapa com
  `layout_projeto.vue`, e `/projetos/:id` redireciona para a primeira etapa pendente.
- `detalhe_projeto.vue` é quebrado em `etapa_roteiro`, `etapa_personagens` e `etapa_cenas`;
  voz e render passam a ser envolvidos por `etapa_voz`/`etapa_render`; `etapa_montagem` traz
  o botão Exportar.
- Tela `/sistema` funde Dashboard e Ferramentas, sem textos de desenvolvimento.
- Acessibilidade básica: `aria-label` em botões só com ícone e status sempre com texto.

Fora do escopo: executor de jobs e progresso real (change 3), prévia de mídia (4), grade e
wizard de projetos e edição de personagens (7), reescrever a lógica das telas de voz e render,
migrar as demais rotas de projeto para o router novo.

## Capabilities

### New Capabilities
- `design-estudio`: temas, tokens, tipografia local, componentes base e regras de
  acessibilidade da interface.

### Modified Capabilities
- `shell-workspace`: tema padrão escuro e alternância fora do dashboard; rail, topo com
  breadcrumb e chip de GPU, dock de jobs.
- `pipeline-producao`: pipeline calculada no backend com as regras do roadmap §5 (voz não
  bloqueia render) e stepper que bloqueia a navegação com motivo.
- `telas-projeto`: o detalhe vira um layout com etapas aninhadas; a montagem ganha Exportar;
  o acompanhamento de job passa da barra global para o dock.
- `dashboard-controle`: recursos e fila passam a ficar na tela Sistema.

## Impact

- Backend: `backend/modulos/servico_estado_projeto.ts` (novo), `backend/rotas/projetos.ts`
  (novo), `backend/servidor.ts` (monta o router), `backend/modulos/temas.ts` (padrão escuro).
- Contrato: `compartilhado/contratos/pipeline.ts` (novo); `frontend/src/api.ts` ganha
  `obter_pipeline`.
- Frontend: `App.vue`, `router.ts`, `vuetify.ts`, `estilos/tokens.css`, `componentes/base/*`,
  `componentes/dock_jobs.vue`, `stores/projeto_atual.ts`, `stores/tema.ts`, `telas/projeto/*`,
  `telas/sistema.vue`.
- Dependências npm: `@fontsource-variable/inter` e `@fontsource/jetbrains-mono`.
- Testes: `testes/servico_estado_projeto.test.ts`, `testes/rotas_projetos_pipeline.test.ts`,
  `testes/ui/*.test.ts`; ajuste do tema padrão em `servidor.test.ts`, `e2e_smoke.test.ts`.
