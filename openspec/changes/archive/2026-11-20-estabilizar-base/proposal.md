# Proposal

## Why

O detalhe do projeto trava em "Carregando…" (`estado_voz.value?.every` sobre um objeto e o typo `127.0.1`), a Render e o Dashboard mostram atributos como texto e componentes do Vuetify 2, e uma exceção no backend vira HTML 500. Os tipos do frontend divergem do backend (`EstadoRender`, `faltantes`, `alias`) e não existe teste de componente, por isso esses bugs passaram. É a change 1 do roadmap (`docs/003-reanalise/roadmap.md`): base correta e testável antes do redesign.

## What Changes

- Infraestrutura de teste de componente: `@vue/test-utils` + `happy-dom`, `vitest.config.ts` com dois projetos (node e `testes/ui`) e alias `@compartilhado` no vitest, no renderer do electron-vite e nos tsconfig.
- Teste instável "C-5 ferramentas" do `e2e_smoke` fica determinístico: `criar_servidor` aceita `probes` e `deps_instalar` injetados.
- `ErroOperacional` único (`backend/modulos/erros.ts`) e middleware `tratar_erro`: toda falha da API vira JSON `{ erro, sugestao?, problemas? }`. Somem as classes duplicadas `ErroRender` (×2), `ErroExport` e `ErroEnredo`; `extrair_arquivo` passa a ter uma só cópia em `servico_comfyui.ts`.
- Contratos de resposta em `compartilhado/contratos/` (zod): Projeto (com `alias`), Personagem, Cena, EstadoRender, EstadoVoz, Job e Erro, com testes que validam a resposta real das rotas.
- `frontend/src/config.ts` com `API_BASE`; `api.ts` usa os tipos compartilhados, repassa `interrompida_na_cena`, `problemas` e `faltantes: number[]`; nenhum `fetch` cru em telas ou stores.
- Hotfixes visuais com teste de componente de fumaça: atributos vazados na Render, `v-simple-table` → `v-table`, classes do Vuetify 2, console de debug só em `import.meta.env.DEV`, ícone `mdiAccount` passado como string.
- Specs alinhadas: o app instala o ComfyUI (render-comfyui segue ferramentas-ollama); export usa `execFile` do Node; dashboard-controle e pipeline-producao ganham a marcação de teste ou tela.

## Capabilities

### New Capabilities
- `testes-componente`: suíte de testes de componente Vue (happy-dom) ao lado da suíte de backend.

### Modified Capabilities
- `servidor-api`: erro sempre em JSON padronizado; dependências de ferramentas injetáveis.
- `contratos-json`: contratos de resposta compartilhados entre backend e frontend.
- `cliente-api`: base única da API, sem `fetch` cru, `ErroApi` com todos os campos do erro.
- `telas-projeto`: detalhe abre sem erro; Render sem atributo vazado.
- `shell-workspace`: console de debug só em desenvolvimento; shell sem classes do Vuetify 2.
- `dashboard-controle`: tabela de GPUs em `v-table`; cenários com marcação de teste ou tela.
- `pipeline-producao`: cenários com marcação de teste ou tela.
- `render-comfyui`: detecção não proíbe mais a instalação (que é do painel Ferramentas).
- `export-video`: o ffmpeg roda por `execFile` do Node, sem Python.

## Impact

- Backend: `servidor.ts`, `modulos/erros.ts` (novo), `job_render_imagem.ts`, `job_render_video.ts`, `job_exportar.ts`, `enredo.ts`, `servico_comfyui.ts`.
- Compartilhado: `compartilhado/contratos/*.ts` (novo).
- Frontend: `config.ts` (novo), `api.ts`, `stores/fila.ts`, `stores/recursos.ts`, telas `primeiro_uso`, `detalhe_projeto`, `render_projeto`, `dashboard`, `ferramentas`, componentes `barra_global`, `debug_console`, `App.vue`.
- Config: `package.json` (devDeps), `vitest.config.ts`, `electron.vite.config.ts`, `tsconfig.*.json`.
- Sem rota nova e sem migration. Respostas de sucesso não mudam de formato.

**Fora do escopo:** redesign visual (change 2), executor de jobs e fila real (change 3), rotas novas, renomear a capability `ferramentas-ollama` (change 8), CORS e token (change 8).
