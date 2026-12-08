# Tasks

Decisões em `design.md` (D1–D11) e `docs/003-reanalise/roadmap.md` §2. Rode `npm test` ao fim de cada tarefa.

> **Execução com modelo local.** O campo `Modelo` indica a dificuldade: `haiku` = simples,
> `sonnet` = média, `opus` = complexa. Com um único modelo local, execute na ordem, uma tarefa
> por vez. Tarefas marcadas **[MANUAL]** param o agente: ele avisa o usuário, mostra o roteiro
> e só segue quando o usuário confirmar o resultado. Nunca rode `ollama stop`.

## 1. Infraestrutura de teste de componente

- [x] 1.1 Instalar happy-dom e test-utils e dividir o vitest em dois projetos
  - Modelo: sonnet
  - Cobre: testes-componente — "As duas suítes rodam juntas"; "Tela montada sem lixo nem erro" (helper)
  - Ler antes: vitest.config.ts, package.json:1-45, frontend/src/vuetify.ts, frontend/src/main.ts, design.md (D1)
  - Arquivos: package.json, vitest.config.ts, testes/ui/setup.ts (novo), testes/ui/montar.ts (novo), testes/ui/fumaca_infra.test.ts (novo)
  - Teste primeiro: `fumaca_infra.test.ts` "monta um v-btn com Vuetify" afirma `wrapper.find('button').exists()` e que `console.error`/`console.warn` não foram chamados; `montar.ts` exporta `montar(componente, opcoes)` e `sem_lixo(wrapper)` (afirma texto sem `:title=` nem `data-testid=`)
  - Feito quando: `npm i -D @vue/test-utils happy-dom` registrado no package.json; projetos `node` (exclui `testes/ui/**`) e `ui` (happy-dom, plugin vue, `server.deps.inline: ['vuetify']`); alias `@compartilhado` no vitest; `npm test` roda as duas suítes e passa (o C-5 instável pode falhar, é a 2.1)

- [x] 1.2 Criar o alias @compartilhado nos tsconfig e o contrato de Erro
  - Modelo: haiku
  - Cobre: testes-componente — "Alias compartilhado resolve"; contratos-json — "Contratos de resposta compartilhados" (Erro)
  - Ler antes: tsconfig.base.json, tsconfig.node.json, tsconfig.web.json, backend/contratos/validar.ts:1-35, design.md (D2, D7)
  - Arquivos: tsconfig.base.json, tsconfig.node.json, tsconfig.web.json, compartilhado/contratos/erro.ts (novo), testes/ui/fumaca_infra.test.ts
  - Teste primeiro: em `fumaca_infra.test.ts`, "alias @compartilhado resolve" importa `esquema_erro` e afirma que `{ erro: 'x', sugestao: 'y', problemas: [{ campo: 'titulo', mensagem: 'm' }], faltantes: [2] }` passa e `{ erro: 'x', extra: 1 }` falha
  - Feito quando: `paths` `@compartilhado/*` no base; `compartilhado/**/*.ts` no `include` de node e web; `esquema_erro` `.strict()` com `erro`, `sugestao?`, `problemas?` (mesmo formato de `ProblemaContrato`), `faltantes?: number[]`, `interrompida_na_cena?: number`; `npm test` e `npm run typecheck` passam

## 2. Teste C-5 determinístico

- [x] 2.1 Injetar probes e deps_instalar em criar_servidor
  - Modelo: sonnet
  - Cobre: servidor-api — "Painel de ferramentas determinístico"
  - Ler antes: backend/servidor.ts:80-100, backend/servidor.ts:189-230, backend/modulos/ferramentas.ts:40-64, backend/modulos/instalar_ferramentas.ts:18-40, testes/e2e_smoke.test.ts:1-60, testes/e2e_smoke.test.ts:136-148, design.md (D3)
  - Arquivos: backend/servidor.ts, testes/e2e_smoke.test.ts
  - Teste primeiro: "C-5 ferramentas" passa a criar o servidor com probes falsas (ffmpeg ok, demais ausentes) e afirma as 5 ferramentas com `ffmpeg.estado === 'ok'` e `comfyui.estado === 'ausente'`
  - Feito quando: 8º parâmetro opcional `deps_ferramentas?: { probes?, deps_instalar? }` com fallback para os reais; demais chamadas de `criar_servidor` intactas; `npx vitest run testes/e2e_smoke.test.ts` passa 5 vezes seguidas

## 3. Erro padronizado no backend

- [x] 3.1 Criar ErroOperacional e o middleware tratar_erro
  - Modelo: sonnet
  - Cobre: servidor-api — "Exceção inesperada vira 500 em JSON", "Erro operacional mantém status e sugestão", "Corpo inválido devolve problemas"
  - Ler antes: backend/servidor.ts:95-125, backend/servidor.ts:233-246, backend/servidor.ts:672-690, design.md (D4)
  - Arquivos: backend/modulos/erros.ts (novo), backend/servidor.ts, testes/erros.test.ts (novo)
  - Teste primeiro: `erros.test.ts` monta um `express()` com rota que lança `new Error('x')` → 500 JSON `{ erro, sugestao }` sem `stack`; rota que lança `ErroOperacional('m','s',422,{ faltantes:[2] })` → 422 `{ erro:'m', sugestao:'s', faltantes:[2] }`; com `criar_servidor`, `POST /api/projetos` com corpo `'{x'` → 400 JSON e com `{ titulo:'a' }` → 400 com `problemas`
  - Feito quando: `tratar_erro` é o último `app.use` de `criar_servidor`; `npm test` passa; `curl -s -X POST -H "Content-Type: application/json" -d "{x" http://127.0.0.1:8787/api/projetos` devolve JSON

- [x] 3.2 Migrar ErroRender e unificar extrair_arquivo
  - Modelo: sonnet
  - Cobre: servidor-api — "Erro operacional mantém status e sugestão"; render-comfyui — "ComfyUI indisponível"
  - Ler antes: backend/modulos/job_render_imagem.ts:1-134, backend/modulos/job_render_video.ts:25-142, backend/modulos/servico_comfyui.ts:50-92, backend/modulos/erros.ts, design.md (D5, D6)
  - Arquivos: backend/modulos/job_render_imagem.ts, backend/modulos/job_render_video.ts, backend/modulos/servico_comfyui.ts, testes/servico_comfyui.test.ts
  - Teste primeiro: em `servico_comfyui.test.ts`, "extrair_arquivo acha imagem e vídeo" afirma `{ filename, subfolder }` para `{ '9': { images: [...] } }` e para `{ '12': { videos: [...] } }`, e `null` sem item `type: 'output'`
  - Feito quando: nenhuma `class ErroRender` nem `function extrair_arquivo` nos jobs (`grep`); os jobs lançam e capturam `ErroOperacional`; `testes/job_render_imagem.test.ts` e `testes/job_render_video.test.ts` passam sem alteração

- [x] 3.3 Migrar ErroExport e ErroEnredo
  - Modelo: haiku
  - Cobre: export-video — "ffmpeg ausente vira erro em pt-BR"; servidor-api — "Erro operacional mantém status e sugestão"
  - Ler antes: backend/modulos/job_exportar.ts:1-147, backend/modulos/enredo.ts:68-82, backend/modulos/job_enredo.ts, testes/enredo.test.ts:15-30, testes/enredo.test.ts:205-213, backend/modulos/erros.ts
  - Arquivos: backend/modulos/job_exportar.ts, backend/modulos/enredo.ts, backend/modulos/job_enredo.ts, testes/enredo.test.ts, testes/job_exportar.test.ts
  - Teste primeiro: em `job_exportar.test.ts`, "ffmpeg ausente vira ErroOperacional" com `vi.mock` de `probes_reais` (`ffmpeg_binario: () => null`) afirma rejeição `instanceof ErroOperacional` com `sugestao` contendo "painel Ferramentas"
  - Feito quando: `grep -rn "ErroExport\|ErroEnredo" backend testes` vazio; `npm test` passa

## 4. Contratos de resposta compartilhados

- [x] 4.1 Criar contratos de Projeto, Personagem e Cena com teste de resposta real
  - Modelo: sonnet
  - Cobre: contratos-json — "Resposta real das rotas valida contra o contrato" (projeto, personagens, cenas), "Campo a mais é detectado"
  - Ler antes: backend/contratos/esquema_projeto.ts, backend/modulos/projetos.ts:1-20, backend/modulos/personagens.ts:8-20, backend/modulos/enredo.ts:50-66, backend/servidor.ts:233-370, testes/e2e_f1.test.ts:1-60, compartilhado/contratos/erro.ts
  - Arquivos: compartilhado/contratos/projeto.ts (novo), compartilhado/contratos/personagem.ts (novo), compartilhado/contratos/cena.ts (novo), compartilhado/contratos/index.ts (novo), testes/contratos_resposta.test.ts (novo)
  - Teste primeiro: `contratos_resposta.test.ts` sobe `criar_servidor` com Ollama fake, cria projeto e personagem, gera enredo e faz `esquema_projeto_resposta.parse` em `GET /api/projetos/:id`, `esquema_personagem.parse` em cada personagem, `esquema_cena.parse` em cada cena e `esquema_erro.parse` no 404; e `{ ...projeto, x: 1 }` é rejeitado citando `x`
  - Feito quando: esquemas `.strict()` com `z.infer` exportado em `index.ts` (projeto inclui `alias`, `enredo: string|null`, `criado_em`, `atualizado_em`); backend importa só por caminho relativo; `npm test` passa

- [x] 4.2 Criar contratos de EstadoRender, EstadoVoz e Job
  - Modelo: sonnet
  - Cobre: contratos-json — "Resposta real das rotas valida contra o contrato" (estado de render, estado de voz, jobs)
  - Ler antes: backend/servidor.ts:140-160, backend/servidor.ts:549-576, backend/servidor.ts:656-675, backend/modulos/fila_jobs.ts:8-22, testes/contratos_resposta.test.ts, compartilhado/contratos/index.ts
  - Arquivos: compartilhado/contratos/estado_render.ts (novo), compartilhado/contratos/estado_voz.ts (novo), compartilhado/contratos/job.ts (novo), compartilhado/contratos/index.ts, testes/contratos_resposta.test.ts
  - Teste primeiro: no mesmo teste, `GET /api/projetos/:id/estado-render` passa em `esquema_estado_render` (`cenas[]: { ordem, imagem: boolean, video: boolean }`, `final`), `GET /api/voz/:id/estado` em `esquema_estado_voz` (`alias`, `cenas[]: { ordem, status|null, audio: boolean }`) e `GET /api/jobs` em `esquema_job` para cada item
  - Feito quando: `npm test` e `npm run typecheck` passam

## 5. Cliente único e detalhe do projeto

- [x] 5.1 Criar config.ts e tipar api.ts pelos contratos com ErroApi completo
  - Modelo: sonnet
  - Cobre: cliente-api — "Render interrompida repassa a cena", "Export sem vídeos repassa faltantes numéricos", "Validação repassa problemas"
  - Ler antes: frontend/src/api.ts:1-125, testes/cliente_api.test.ts:1-60, electron.vite.config.ts, compartilhado/contratos/index.ts, design.md (D2, D8)
  - Arquivos: frontend/src/config.ts (novo), frontend/src/api.ts, electron.vite.config.ts, testes/cliente_api.test.ts
  - Teste primeiro: em `cliente_api.test.ts`, 422 com `interrompida_na_cena: 3` → `ErroApi.interrompida_na_cena === 3`; 422 com `faltantes: [2, 4]` → `faltantes` igual a `[2, 4]`; 400 com `problemas` → mesmos `problemas`
  - Feito quando: `API_BASE` só em `config.ts`; `Projeto`, `Personagem`, `Cena`, `EstadoRender`, `EstadoVoz` vêm de `@compartilhado/contratos` por `import type` (mantenha `EstadoCenaVoz` como alias temporário até a 5.4); alias no `renderer` do electron-vite; `npm test` e `npm run typecheck` passam

- [x] 5.2 Adicionar funções de jobs, recursos e workspace e tirar o fetch cru das stores
  - Modelo: sonnet
  - Cobre: cliente-api — "Funções novas usam a base única"
  - Ler antes: frontend/src/stores/fila.ts, frontend/src/stores/recursos.ts, frontend/src/telas/ferramentas.vue:140-195, backend/servidor.ts:120-160, backend/rotas/recursos.ts:40-60, frontend/src/api.ts:100-125
  - Arquivos: frontend/src/api.ts, frontend/src/stores/fila.ts, frontend/src/stores/recursos.ts, frontend/src/telas/ferramentas.vue, testes/cliente_api.test.ts
  - Teste primeiro: `listar_jobs`, `retomar_job(id)`, `obter_recursos`, `obter_workspace`, `definir_workspace(caminho)` chamam `${API_BASE}/api/jobs`, `/api/jobs/:id/retomar` (POST), `/api/recursos`, `/api/workspace` (GET e PUT) e devolvem o corpo
  - Feito quando: stores sem `fetch(` e sem `const API_BASE`; `EventSource` de fila e ferramentas usa `API_BASE` de `config.ts`; `npm test` e `npm run typecheck` passam; painel de jobs e Dashboard no app real ficam para a 8.1b

- [x] 5.3 Tirar o fetch cru do primeiro uso
  - Modelo: haiku
  - Cobre: cliente-api — "Nenhum fetch cru fora do cliente" (primeiro uso); testes-componente — "Tela montada sem lixo nem erro"
  - Ler antes: frontend/src/telas/primeiro_uso.vue, testes/ui/montar.ts
  - Arquivos: frontend/src/telas/primeiro_uso.vue, testes/ui/primeiro_uso.test.ts (novo)
  - Teste primeiro: `primeiro_uso.test.ts` com `vi.mock` de `api.ts` (`obter_workspace` → caminho padrão) monta a tela, afirma o caminho exibido e `sem_lixo(wrapper)`; ao confirmar, `definir_workspace` é chamada
  - Feito quando: sem `fetch(` nem `API_BASE` no arquivo; `npm test` passa

- [x] 5.4 Corrigir o detalhe do projeto e travar a regra sem fetch cru
  - Modelo: sonnet
  - Cobre: telas-projeto — "Detalhe carrega sem TypeError", "Detalhe abre no app real"; cliente-api — "Nenhum fetch cru fora do cliente"
  - Ler antes: frontend/src/telas/detalhe_projeto.vue:182-335, frontend/src/api.ts:240-271, testes/ui/montar.ts
  - Arquivos: frontend/src/telas/detalhe_projeto.vue, frontend/src/api.ts, testes/ui/detalhe_projeto.test.ts (novo), testes/frontend_sem_fetch_cru.test.ts (novo)
  - Teste primeiro: `detalhe_projeto.test.ts` com API mockada (estado de voz `{ alias, cenas: [{ ordem: 1, status: null, audio: true }] }`) afirma que "Carregando projeto…" some, o título aparece, `sem_lixo` e nenhum `console.error`; `frontend_sem_fetch_cru.test.ts` (node) varre `frontend/src` e afirma zero `fetch(` e zero `127.0.` fora de `api.ts` e `config.ts`
  - Feito quando: `estado_voz` é `EstadoVoz | null` carregado por `obter_estado_voz`; `vozesOk` usa `estado_voz.value?.cenas.every(c => c.audio)`; alias `EstadoCenaVoz` removido; `npm test` e typecheck passam; o print `evidencias/detalhe.png` fica para a 8.1b

## 6. Hotfixes visuais

- [x] 6.1 Corrigir atributos vazados e a classe grow na Render
  - Modelo: haiku
  - Cobre: telas-projeto — "Render sem lixo", "Render limpa no app real"
  - Ler antes: frontend/src/telas/render_projeto.vue:60-160, frontend/src/telas/render_projeto.vue:161-200, testes/ui/montar.ts
  - Arquivos: frontend/src/telas/render_projeto.vue, testes/ui/render_projeto.test.ts (novo)
  - Teste primeiro: `render_projeto.test.ts` monta com API mockada (`listar_loras` → `[]`, 2 cenas) e afirma `sem_lixo`, `[data-testid="notica-sem-loras"]` presente e 2 itens de cena
  - Feito quando: os `>` extras das linhas 83, 123 e 141 saem (atributos voltam para dentro da tag); `grow` → `flex-grow-1`; `npm test` passa; o print `evidencias/render.png` fica para a 8.1b

- [x] 6.2 Trocar v-simple-table por v-table no Dashboard
  - Modelo: haiku
  - Cobre: dashboard-controle — "Tabela de GPUs renderiza", "Dashboard no app real"
  - Ler antes: frontend/src/telas/dashboard.vue:60-165, testes/ui/montar.ts
  - Arquivos: frontend/src/telas/dashboard.vue, testes/ui/dashboard.test.ts (novo)
  - Teste primeiro: `dashboard.test.ts` com API mockada (2 GPUs) afirma `[data-testid="tabela-gpus"] table` presente, `gpu-linha-0` e `gpu-linha-1`, e nenhum aviso "Failed to resolve component"
  - Feito quando: `npm test` passa; o print `evidencias/dashboard.png` fica para a 8.1b

- [x] 6.3 Mostrar o console de debug só em DEV com ícone válido
  - Modelo: haiku
  - Cobre: shell-workspace — "Build de produção sem console", "Dev com console e ícone"
  - Ler antes: frontend/src/componentes/debug_console.vue, frontend/src/App.vue:1-30, design.md (D9)
  - Arquivos: frontend/src/componentes/debug_console.vue, testes/ui/debug_console.test.ts (novo)
  - Teste primeiro: com `vi.stubEnv('DEV', false)` e logs, o componente não renderiza nada; com DEV verdadeiro, renderiza e o botão contém `svg` e não o texto `mdiAccount`
  - Feito quando: guarda `import.meta.env.DEV` dentro do componente; ícone `mdiDeleteSweep` de `@mdi/js`; `npm test` passa

- [x] 6.4 Trocar classes do Vuetify 2 e travar com teste de varredura
  - Modelo: sonnet
  - Cobre: shell-workspace — "Nenhuma classe do Vuetify 2", "Barra global montada sem erro"
  - Ler antes: frontend/src/componentes/barra_global.vue:1-160, frontend/src/telas/primeiro_uso.vue:10-30, frontend/src/telas/ferramentas.vue:20-30, testes/ui/montar.ts, design.md (D10)
  - Arquivos: frontend/src/componentes/barra_global.vue, frontend/src/telas/ferramentas.vue, frontend/src/telas/primeiro_uso.vue, testes/classes_vuetify.test.ts (novo), testes/ui/barra_global.test.ts (novo)
  - Teste primeiro: `classes_vuetify.test.ts` (node) varre `frontend/src/**/*.vue` e afirma zero `(?<!text-)body-2`, `white--text`, classe `grow`, `text-title-medium` e `color="medium"`; `barra_global.test.ts` monta com a fila vazia e com 1 job e afirma `sem_lixo` e nenhum `console.error`
  - Feito quando: `npm test` passa

## 7. Specs

- [x] 7.1 Corrigir o Purpose de export-video
  - Modelo: haiku
  - Cobre: export-video — "Exportação de MP4 final" (alinhamento do Purpose; ver design "Pendências")
  - Ler antes: openspec/specs/export-video/spec.md:1-6
  - Arquivos: openspec/specs/export-video/spec.md
  - Teste primeiro: não se aplica (documento); conferência por `grep -n "Python" openspec/specs/export-video/spec.md` vazio no Purpose
  - Feito quando: o Purpose diz "via ffmpeg chamado pelo Node (`execFile`, sem shell)"; `openspec validate estabilizar-base --strict` passa

## 8. Verificação

- [x] 8.1 Rodar a suíte e o typecheck
  - Modelo: haiku
  - Cobre: todos os cenários desta change (parte automatizada)
  - Ler antes: nenhum arquivo; só a saída dos comandos
  - Arquivos: nenhum
  - Teste primeiro: não se aplica (verificação)
  - Feito quando: `npm test` e `npm run typecheck` passam; se algo falhar, o agente corrige na tarefa de origem antes de seguir

- [x] 8.1b [MANUAL] Conferir os cenários na tela e gerar os prints
  - Modelo: usuário
  - Cobre: telas-projeto — "Detalhe abre no app real"; telas-projeto — "Render limpa no app real"; dashboard-controle — "Dashboard no app real"; painel de jobs carregando; os cenários de `pipeline-producao` só ganharam marcação e são verificados na change 2
  - Roteiro: 1) No PowerShell, em `D:\Projects\gangoy-videos`, rode `npm run dev` e espere o app Electron abrir. 2) Abra um projeto que já tenha enredo e entre no detalhe: deve sumir "Carregando projeto…" e o console (F12) não pode ter erro; salve o print como `openspec/changes/estabilizar-base/evidencias/detalhe.png`. 3) Entre na Render do mesmo projeto: nenhum texto de atributo solto na tela; print `evidencias/render.png`. 4) Abra o Dashboard: a tabela de GPUs e a contagem da fila aparecem, e o painel de jobs carrega; print `evidencias/dashboard.png`. 5) Feche o app e responda ao agente com "ok" ou com o que viu de errado.
  - O agente: antes de parar, confirma que a 8.1 passou (`npm test` e `npm run typecheck`) e que `openspec/changes/estabilizar-base/evidencias/` existe. Depois para, mostra o roteiro e só segue quando o usuário confirmar o resultado.
  - Feito quando: o usuário confirma e os três prints existem em `evidencias/`
  - Resultado (2026-11-20): verificado por Claude no renderer (Vite :5199) com a API real sem auto-início do ComfyUI. Detalhe abre sem "Carregando…" travado e sem erro no console; Render sem atributos vazados; Dashboard com `v-table` e 2 GPUs reais. Prints em `evidencias/*.jpg`. Observação para a change 2: na primeira carga do Dashboard a store de recursos falhou em silêncio (nvidia-smi lento) e só mostrou as GPUs ao recarregar; o `estado_tela` com "tentar de novo" deve cobrir isso.
