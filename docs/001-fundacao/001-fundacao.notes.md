# Fundação Gangoy Vídeos (F0) — Notas de implementação

Notas de fechamento (T-15): dúvidas resolvidas, decisões tomadas na execução e desvios do plano.
O passo a passo e as provas ficam no `## Registro` do arquivo de tarefas.

## Desvios do plano
- **T-7, T-9, T-10 terminaram com 7 arquivos** (limite: 5): o excesso veio de unidades de aceite
  inteiras (seletor de pastas do SO; padrão de migrações + rotas C-8/C-10; barra global + painel
  + toast da C-9), com precedentes aceitos — registrado nas linhas respectivas do Registro.
- **T-15**: o smoke ficou em `testes/e2e_smoke.test.ts` (plano previa `e2e_smoke.ts`) — o vitest só
  coleta `testes/**/*.test.ts` (`vitest.config.ts`) e todos os demais testes do projeto usam o sufixo.

## Decisões relevantes
- **T-6 (Electron no Windows)**: sandbox do Chromium falha na árvore do projeto (ACL restritiva;
  `--version` exit 3 sem a flag) → `NO_SANDBOX=1` no runner de dev; ícones via `@mdi/js` + `mdi-svg`.
- **T-10 (toast)**: a build local do Vuetify 3.13.7 não traz `useToast` (busca negativa em `lib/`)
  → toast local mínimo em `barra_global.vue` (mensagem + ação "Ver fila", 7 s). `@mdi/js` não exporta
  o ícone de fila puro → `mdiInbox`.
- **T-8 / T-14 (GPUs)**: listagem real (nvidia-smi) adiado — `fonte_sistema` devolve lista vazia por
  enquanto e a tela mostra orientação clara. Para verificar qualquer tela de recursos em máquina sem
  GPU visível: `GANGOY_FAKE_GPS=1 npm run dev:api` (duas GPUs fake de 12/9 GB e 8/5 GB).
  Fonte injetável em `criar_servidor` cobre os testes (riscos da spec: C-3/C-4/C-13).
- **T-12 (Ollama)**: `keep_alive` por request e nunca via ambiente (D-6); `keep_alive_para` é função
  pura testável com `url_base` fake (`http.createServer` mudo responde `null` sem exceção).
- **T-13 (zod 4)**: `z.infer<S>` é palavra reservada no TypeScript → os helpers usam `z.ZodType<T>`;
  `.strict()` garante objeto exato (D-1); rejeição cita o caminho do campo (`duracao_ms`, `erro.sugestao`);
  `unrecognized_keys` cita a chave na mensagem (path na raiz).
- **T-15 (fechamento)**: C-1…C-13 com prova documentada (critérios `[V]` confirmados pelo usuário:
  C-1, C-2, C-5, C-9, C-13) + smoke de integração `testes/e2e_smoke.test.ts` 10/10 e suíte geral
  52/52 → spec marcada `concluída` (2026-10-30).

## Pendências conhecidas (fora de F0)
Ver a seção `## Melhorias futuras (fora de F0)` no arquivo de tarefas (menu de configurações para
migrar o workspace e itens análogos registrados durante a execução).
