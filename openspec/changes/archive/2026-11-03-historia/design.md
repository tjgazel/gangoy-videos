## Context

F1 sobre a base da F0 (fila, SSE, `servico_ollama`, padrão de erro `mensagem` + `sugestao`). Ollama local, com janela de contexto curta.

## Decisões

- **DT-1:** PKs = UUID v4 (`crypto.randomUUID()`); seeds = SHA-256 hex (64 chars) gerados pelo servidor, nunca enviados pelo cliente.
- **DT-2:** Seed de personagem = `hex(sha256(projeto_id + ":" + nome))`; determinístico e imutável.
- **DT-3:** Seed de cena = `hex(sha256(projeto_id + ":cena:" + ordem))`; ordem 1-based, imutável.
- **DT-4:** `num_cenas` (default 5) define quantas cenas o Ollama devolve; quantidade diferente é rejeitada pelo contrato, com mensagem em pt-BR citando o campo.
- **DT-5:** Re-gerar substitui as cenas (DELETE + INSERT); sem histórico de enredos em F1.
- **DT-6:** `chat_ollama(pedido)` é parâmetro opcional do módulo `enredo` (produção usa `fetch`; testes usam `http.createServer` fake); o prompt é a função exportada `montar_prompt(projeto, personagens)`.
- **DT-7:** `estilo` (LoRA/checkpoint) é string livre e opcional; a validação de existência fica na F2.
- **DT-8:** O texto `enredo` fica na coluna `enredo` de `projetos` (NULL até gerar); as cenas ficam na tabela `cenas` (FK `projetos.id`).
- **DT-9:** `GET /api/modelos` usa `listar_modelos(url_base)` do `servico_ollama.ts`; Ollama ausente ou mudo devolve lista vazia com status 200, não 500.

## Modelo de dados

**`projetos`** (003): `id` TEXT PK; `titulo` TEXT NOT NULL; `descricao` TEXT DEFAULT ''; `modelo` TEXT NOT NULL; `estilo` TEXT NULL; `resolucao` TEXT NOT NULL CHECK ('720p','1080p') DEFAULT '720p'; `duracao_cena_s` INTEGER CHECK 3–30 DEFAULT 7; `num_cenas` INTEGER CHECK 1–30 DEFAULT 5; `enredo` TEXT NULL; `criado_em`, `atualizado_em` INTEGER (epoch s).

**`personagens`** (004): `id` PK; `projeto_id` FK NOT NULL; `nome`; `descricao_visual`; `seed` (hex 64); `criado_em`; UNIQUE(`projeto_id`, `nome`).

**`cenas`** (005): `id` PK; `projeto_id` FK NOT NULL; `ordem` (1-based); `descricao`; `seed` (hex 64); `criado_em`; UNIQUE(`projeto_id`, `ordem`).

## Contratos zod (todos `strict`)

- **EsquemaProjeto:** `titulo` string min 2; `descricao` default ""; `modelo` string min 1; `estilo` string min 1, nulo ou ausente; `resolucao` "720p"|"1080p" (default "720p"); `duracao_cena_s` int 3–30 (default 7); `num_cenas` int 1–30 (default 5).
- **EsquemaPersonagem:** `nome` e `descricao_visual`, string min 1. O seed é calculado no servidor.
- **RespostaEnredoOllama:** `{ ok: true, enredo: string min 1, cenas: [{ ordem: int ≥ 1, descricao: string min 1 }] min 1 }`. Falha de validação gera job `erro` com `mensagem` + `sugestao`.

## Decisões tomadas na execução

- Problemas resolvidos: `acao_ferramenta` removida por engano ao editar `api.ts` (restaurada; o `vue-tsc` detectou); erro `TS2352` em `servidor.ts` (cast desnecessário removido); atributo `icon` duplicado em `v-btn` de `card_cena.vue`; typo `proyecto` em `enredo.ts`.
- Provas: contratos 10/10, projetos 6/6, personagens 5/5, enredo 5/5, job_enredo 3/3, E2E `e2e_f1.test.ts` 16/16; `vue-tsc` e `tsc` limpos; critérios `[V]` C-6 e C-7 confirmados.

## Riscos / Trade-offs

- Alguns modelos devolvem texto bruto em vez de JSON → tratar como falha e sugerir "Use um modelo de linguagem (não de visão) para gerar o enredo."
- Muitos personagens + `num_cenas` alto podem exceder a janela do Ollama → aviso opcional na UI, sem bloquear.
- `estilo` livre em F1 → a UI pode mostrar um placeholder de orientação.

## Pendências para a F2

1. Histórico de enredos: F1 substitui; F2 deve manter versões para comparação.
2. Validar a existência de LoRA/estilo (ComfyUI).
3. Progresso do job por cena (hoje o `job_atualizado` é indeterminado).
4. `GET /api/modelos` com Ollama real: o fake do E2E não implementa `/api/tags`.
5. Link "Projetos" no `cabecalho.vue`, como acabamento antes do build.
