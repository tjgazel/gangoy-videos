# F1 — História — Notas de Decisão e Encerramento

> Criada em: 2026-11-03
> F1 concluída em: 2026-11-03 (T-1…T-8, C-1…C-8)
> Suíte final: **97/97** testes em 17 arquivos

---

## O que foi entregue

| Tarefa | Conteúdo | Prova |
|---|---|---|
| T-1 | Contratos zod (projeto, personagem, cena, enredo) — `strict`, `unrecognized_keys` | `contratos_f1.test.ts` (10/10) |
| T-2 | Migrations 003/004/005 + CRUD projetos (SQLite `node:sqlite`) | `projetos.test.ts` (6/6) |
| T-3 | CRUD personagens + seed SHA-256 + `GET /api/modelos` + rotas F1 | `personagens.test.ts` (5/5) |
| T-4 | Módulo enredo (prompt pt-BR, Ollama injetável, `chat_ollama`, seed cena DT-3) | `enredo.test.ts` (5/5) |
| T-5 | Job `gerar_enredo` na fila (pendente→executando→concluido/erro) + SSE | `job_enredo.test.ts` (3/3) |
| T-6 | Telas `projetos.vue`, `novo_projeto.vue`, `router`, `stores/projetos.ts`, `api.ts` | `vue-tsc` exit 0; C-6 confirmada |
| T-7 | Tela `detalhe_projeto.vue` + `card_cena.vue` + roteamento `/projetos/:id` | `vue-tsc` exit 0; C-7 confirmada |
| T-8 | **E2E** `e2e_f1.test.ts` (16 casos) — confirma C-1…C-5, C-8 | `e2e_f1.test.ts` (16/16) |

---

## Decisões que valem para F2+

| ID | Decisão |
|---|---|
| **DT-2** | Seed personagem: `hex(sha256(projeto_id + ":" + nome))`. Determinístico e imutável. |
| **DT-3** | Seed cena: `hex(sha256(projeto_id + ":cena:" + ordem))`, 1-based. |
| **DT-5** | Re-gerar = `DELETE + INSERT` (sem histórico em F1). F2 pode estender. |
| **DT-6** | `chat_ollama()` injetável como parâmetro opcional. F2 segue este padrão. |
| **DT-8** | `enredo` (texto) fica na coluna de `projetos`; cenas em `cenas`. |

---

## Pendências conhecidas para F2

1. **Histórico de enredos**: F1 substitui; F2 deve manter versões para comparação.
2. **LoRA/estilo**: `estilo` é string livre; validação de existência fica em F2 (ComfyUI).
3. **Progresso do job**: F0 tem `job_atualizado` indeterminado; F2 traz progresso por cena.
4. **`GET /api/modelos` com Ollama real**: em teste (`e2e_f1`) o fake não implementa `/api/tags` → lista vazia. Verificar com Ollama instalado.
5. **Navegação no cabeçalho**: o link "Projetos" no `cabecalho.vue` pode ser adicionado como polish antes do build.

---

## Problemas encontrados e resolvidos

| Problema | Resolução |
|---|---|
| `acao_ferramenta` removida acidentalmente na edição de `api.ts` (T-6) | Restaurada; `vue-tsc` detectou (T-6, C-6) |
| Erro de tipo `TS2352` em `servidor.ts` (cast de `ResultadoEnredo`) | Removido cast desnecessário (`res.json(resultado.enredo)`) |
| Atributo `icon` duplicado em `v-btn` (`card_cena.vue`) | Removido shorthand boolean; mantido `:icon="mdi..."` |
| `proyecto` (typo) em `enredo.ts` | Corrigido para `projeto` |
