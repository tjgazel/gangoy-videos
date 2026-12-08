# Design

## Context

Decisões compartilhadas (alias `@compartilhado`, formato do erro, `config.ts`, pasta `testes/ui`) já estão no roadmap (`docs/003-reanalise/roadmap.md` §2) e não são redecididas aqui. Este documento registra só as decisões locais da change 1.

Restrições: `servidor.ts` tem 845 linhas e `criar_servidor` tem 7 parâmetros posicionais usados por 15 arquivos de teste; o backend roda com `tsx` sem `tsconfig.json` na raiz; vitest 5.0.5 instalado; `@vue/test-utils` e `happy-dom` ainda não instalados.

## Goals / Non-Goals

**Goals:** mudanças pequenas e reversíveis, sem quebrar as chamadas atuais de `criar_servidor` nem o formato das respostas de sucesso.

**Non-Goals:** reescrever as rotas para lançar erro em vez de responder 422 à mão; trocar as interfaces do backend pelos tipos compartilhados; unificar o SSE de `ferramentas.vue` com `stores/fila.ts` (change 3).

## Decisions

- **D1 · Vitest com `test.projects`.** Dois projetos inline com `extends: true`: `node` (`testes/**/*.test.ts`, exclui `testes/ui/**`) e `ui` (`testes/ui/**/*.test.ts`, `environment: 'happy-dom'`, plugin `@vitejs/plugin-vue`, `server.deps.inline: ['vuetify']` para o CSS do Vuetify). Helper `testes/ui/montar.ts` cria Vuetify (componentes e diretivas), Pinia e um router em memória, e espiona `console.error`/`console.warn`. Alternativa descartada: arquivo `vitest.workspace.ts` (formato antigo, removido no vitest 4+).
- **D2 · Alias.** `paths` `@compartilhado/*` em `tsconfig.base.json`; `include` de `tsconfig.node.json` e `tsconfig.web.json` ganha `compartilhado/**/*.ts`; `resolve.alias` no vitest e no `renderer` do electron-vite. **O backend importa `compartilhado/` por caminho relativo**, porque o `tsx` não lê `tsconfig.base.json`. O frontend usa só `import type` dos contratos, então o zod não entra no bundle do renderer.
- **D3 · Ferramentas injetáveis.** 8º parâmetro opcional de `criar_servidor`: `deps_ferramentas?: { probes?: ProbesFerramentas; deps_instalar?: DepsInstalarFerramentas }`, com fallback para `probes_reais()`/`deps_instalar_reais()`. Não reordena nada; o objeto de opções único fica para a change 8 (`Config` central).
- **D4 · `ErroOperacional`.** `class ErroOperacional extends Error` com `mensagem`, `sugestao`, `status` (padrão 422) e `extras?: Record<string, unknown>` (para `faltantes`, `interrompida_na_cena`). Mantém o campo `mensagem`, que os jobs já leem. Middleware `tratar_erro` (4 argumentos) é o último `app.use`: `ErroOperacional` → `status` + `{ erro, sugestao, ...extras }`; `SyntaxError` do `express.json` → 400 `{ erro: 'JSON inválido.' }`; o resto → 500 `{ erro: 'Erro interno no servidor.', sugestao: 'Tente de novo; se persistir, veja o log da API.' }` com `console.error`. Express 5 já encaminha rejeição de handler async. As rotas que hoje respondem 422 à mão continuam como estão.
- **D5 · Migração em passos.** (a) `erros.ts` + middleware; (b) `ErroRender` dos dois jobs de render + `extrair_arquivo`; (c) `ErroExport`; (d) `ErroEnredo` (o export some; `job_enredo.ts` e `testes/enredo.test.ts` passam a usar `ErroOperacional`). Cada passo roda a suíte inteira.
- **D6 · `extrair_arquivo` único.** Fica a versão de `job_render_video.ts` (procura `{ filename, type: 'output' }` em qualquer lista da saída), que cobre `images[]` e `videos[]`. Vai para `servico_comfyui.ts` exportada.
- **D7 · Contratos.** Um arquivo por entidade em `compartilhado/contratos/` (`projeto`, `personagem`, `cena`, `estado_render`, `estado_voz`, `job`, `erro`) e `index.ts` que reexporta esquemas e tipos (`z.infer`). Todos `.strict()`, para que campo novo no backend sem contrato quebre o teste. O backend não troca suas interfaces nesta change: o teste `testes/contratos_resposta.test.ts` valida a resposta real das rotas. `Erro` aceita `faltantes: number[]` e `interrompida_na_cena: number` opcionais.
- **D8 · Cliente.** `frontend/src/config.ts` exporta só `API_BASE = 'http://127.0.0.1:8787'`. `api.ts` ganha `listar_jobs`, `retomar_job`, `obter_recursos`, `obter_workspace`, `definir_workspace`. As `EventSource` de `stores/fila.ts` e `ferramentas.vue` continuam, mas leem `API_BASE` de `config.ts`. A regra "sem fetch cru" é garantida por um teste node que varre `frontend/src`.
- **D9 · Console de debug.** O guarda `import.meta.env.DEV` fica dentro de `debug_console.vue` (testável com `vi.stubEnv('DEV', false)`), não no `App.vue`. O botão de limpar usa `mdiDeleteSweep` importado de `@mdi/js`.
- **D10 · Mapa de classes.** `body-2` → `text-body-2`; `white--text` → `text-white`; `grow` → `flex-grow-1`; `text-title-medium` → `text-subtitle-1`; `color="medium"` não aparece hoje no código, mas entra na varredura do teste para não voltar.
- **D11 · Marcação nas specs antigas.** O `validate --strict` recusa renomear cenário dentro de MODIFIED. Em `dashboard-controle` e `pipeline-producao` o nome do cenário fica igual e a marcação `(verificação na tela)` vai no fim da linha THEN.

## Risks / Trade-offs

- [happy-dom sem alguma API que o Vuetify usa (ResizeObserver, `matchMedia`)] → `testes/ui/setup.ts` define stubs mínimos; se faltar algo, o stub entra lá, nunca na tela.
- [Contrato `strict` quebra quando uma change futura adiciona campo] → é o objetivo: a change que adiciona o campo atualiza o contrato no mesmo commit.
- [`pipeline-producao` diz que voz bloqueia render, e o roadmap §5 diz que não] → aqui só ganha a marcação; a change 2 reescreve o requisito.

## Pendências registradas

- Renomear a capability `ferramentas-ollama` (virou o depósito de toda a instalação): change 8.
- O `## Purpose` de `export-video` cita "Python embutido"; delta não altera Purpose, então a tarefa 7.1 edita `openspec/specs/export-video/spec.md` à mão.
