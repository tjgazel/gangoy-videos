# Projeto e Enredo (F1 — História) — Especificação

> Status: concluída em 2026-11-03
> Criada em: 2026-11-03
> F0 concluída em: 2026-10-30 (52/52 testes, spec `001-fundacao.spec.md` `concluída`)

## Objetivo
Permitir ao usuário criar um projeto de vídeo (título, personagens, modelo Ollama, parâmetros) e gerar um enredo narrativo + cenas ordenadas com seed determinístico via Ollama local. O resultado alimenta a F2 (imagens/vídeo) com os inputs já validados em contrato.

## Escopo
- **Dentro:**
  - Migrações SQL 003–005: tabelas `projetos`, `personagens`, `cenas` (SQLite via `node:sqlite`)
  - CRUD de projeto e personagem via API REST local
  - Seed determinístico (SHA-256 hex 64 chars) por personagem e por cena
  - `GET /api/modelos` — lista modelos Ollama instalados (retorna `[]` se Ollama ausente)
  - Geração de enredo: prompt pt-BR + chamada Ollama (injetável) + validação zod strict +
    criação das cenas no banco + gravação do texto `enredo` no projeto
  - Job de geração na fila existente (F0) com `prioridade: interativo`; SSE `job_atualizado`
    durante a execução (reaproveita a infraestrutura da T-9/F0)
  - Contratos zod strict: projeto, personagem, cena, resposta de enredo
  - Telas Vue3: lista de projetos, novo projeto (formulário), detalhe do projeto
    (personagens + enredo + cenas com seed)
  - Métodos no `api.ts` frontend: projeto, personagem, cenas, `gerar_enredo`, `listar_modelos`
- **Fora (F2+):**
  - Render de imagens/vídeos (F2), voz TTS (F3), montagem final (F4), upload (F5)
  - Download/instalação de LoRAs e ComfyUI (F2/F4)
  - Histórico de múltiplos enredos por projeto (revisita ao passado)

## Decisões técnicas
- **DT-1:** PKs (`id`) = UUID v4 (`crypto.randomUUID()`); seeds = SHA-256 hex (64 chars,
  gerados pelo servidor — nunca enviados pelo cliente).
- **DT-2:** Seed personagem = `hex(sha256(projeto_id + ":" + nome))` — determinístico;
  mesmo input sempre devolve o mesmo hash; imutável após criação.
- **DT-3:** Seed cena = `hex(sha256(projeto_id + ":cena:" + ordem))` — ordem 1-based,
  imutável após criação; mesma ordem no mesmo projeto → mesmo seed.
- **DT-4:** `num_cenas` (campo do projeto, default 5) define quantas cenas o Ollama deve
  devolver. A resposta com quantidade diferente de `num_cenas` é rejeitada pela validação
  do contrato (mensagem clara em pt-BR citando o campo).
- **DT-5:** Re-gerar o enredo substitui as cenas anteriores (DELETE + INSERT). F1 não mantém
  histórico de enredos passados; a extensão fica para depois.
- **DT-6:** Ollama é injetável: a função `chat_ollama(pedido) -> unknown` é parâmetro
  opcional do módulo `enredo`; em produção usa `fetch` real; em testes usa `http.createServer`
  fake (mesmo padrão do T-12/F0). O prompt pt-BR é função exportada `montar_prompt(projeto,
  personagens)` — testável em isolamento.
- **DT-7:** `estilo` (nome LoRA/checkpoint) é string livre opcional; a validação de existência
  do arquivo/LoRA fica na F2.
- **DT-8:** O texto `enredo` fica no projeto (coluna `enredo`, NULL quando ainda não gerado);
  as cenas ficam na tabela `cenas` (FK para `projetos.id`).
- **DT-9:** `GET /api/modelos` chama `listar_modelos(url_base)` do `servico_ollama.ts` (T-12/F0)
  e devolve a lista; Ollama ausente/mudo → `[{ modelos: [] }]` (200, não 500).

## Modelo de dados (migrations 003/004/005)

**`projetos`** (003_projetos.sql)

| Coluna | Tipo | Constraint |
|---|---|---|
| `id` | TEXT | PK (UUID v4) |
| `titulo` | TEXT | NOT NULL |
| `descricao` | TEXT | DEFAULT `''` |
| `modelo` | TEXT | NOT NULL (nome Ollama) |
| `estilo` | TEXT | NULL (nome LoRA/checkpoint) |
| `resolucao` | TEXT | NOT NULL, CHECK `('720p','1080p')`, DEFAULT `'720p'` |
| `duracao_cena_s` | INTEGER | NOT NULL, CHECK 3–30, DEFAULT 7 |
| `num_cenas` | INTEGER | NOT NULL, CHECK 1–30, DEFAULT 5 |
| `enredo` | TEXT | NULL (texto narrativo gerado) |
| `criado_em` | INTEGER | NOT NULL (epoch s) |
| `atualizado_em` | INTEGER | NOT NULL (epoch s) |

**`personagens`** (004_personagens.sql)

| Coluna | Tipo | Constraint |
|---|---|---|
| `id` | TEXT | PK (UUID v4) |
| `projeto_id` | TEXT | NOT NULL, FK `projetos.id` |
| `nome` | TEXT | NOT NULL |
| `descricao_visual` | TEXT | NOT NULL |
| `seed` | TEXT | NOT NULL (hex SHA-256, 64 chars) |
| `criado_em` | INTEGER | NOT NULL (epoch s) |
| — | — | UNIQUE(`projeto_id`, `nome`) |

**`cenas`** (005_cenas.sql)

| Coluna | Tipo | Constraint |
|---|---|---|
| `id` | TEXT | PK (UUID v4) |
| `projeto_id` | TEXT | NOT NULL, FK `projetos.id` |
| `ordem` | INTEGER | NOT NULL, 1-based |
| `descricao` | TEXT | NOT NULL |
| `seed` | TEXT | NOT NULL (hex SHA-256, 64 chars) |
| `criado_em` | INTEGER | NOT NULL (epoch s) |
| — | — | UNIQUE(`projeto_id`, `ordem`) |

## Contratos zod

### EsquemaProjeto (criação/atualização — entrada do body)
```ts
z.object({
  titulo:         z.string().min(2),
  descricao:      z.string().default(""),
  modelo:         z.string().min(1),
  estilo:         z.string().min(1).nullish(), // ausente ou null
  resolucao:      z.enum(["720p", "1080p"]).default("720p"),
  duracao_cena_s: z.number().int().min(3).max(30).default(7),
  num_cenas:      z.number().int().min(1).max(30).default(5),
}).strict()
```

### EsquemaPersonagem (criação)
```ts
z.object({
  nome:             z.string().min(1),
  descricao_visual: z.string().min(1),
}).strict()
```
Seed é computado no servidor (DT-2) — não é campo de input.

### RespostaEnredoOllama (o que o Ollama deve devolver como JSON)
```ts
z.object({
  ok:     z.literal(true),
  enredo: z.string().min(1),
  cenas:  z.array(z.object({
    ordem:     z.number().int().min(1),
    descricao: z.string().min(1),
  }).strict()).min(1),
}).strict()
```
O módulo `enredo` valida este contrato antes de gravar no banco; falha de validação →
job `erro` com `mensagem` + `sugestao` (padrão F0 C-8).

## Critérios de aceite
Cada critério é verificável por teste automatizado `[T]` ou na tela `[V]`.

- **C-1** `[T]` Projeto: pode ser criado com título/modelo validos; aparece na listagem
  (ordenado por `criado_em` desc); `GET /api/projetos/:id` retorna os campos;
  `PUT /api/projetos/:id` atualiza; `DELETE /api/projetos/:id` remove;
  `GET /api/projetos/nonexistente` → 404 com msg pt-BR.
- **C-2** `[T]` Personagem: criado (nome + `descricao_visual`); campo `seed` hex de
  64 chars presente na resposta; mesmo `projeto_id` + `nome` → mesmo seed (idempotência
  do hash); `POST` com `nome` já existente no projeto → 409 com msg pt-BR;
  `DELETE` não afeta cenas de outros personagens.
- **C-3** `[T]` Cena: criada pelo enredo em ordem 1..N; `seed` hex determinístico
  (mesmo input sempre devolve o mesmo output); `GET /api/projetos/:id/cenas` retorna
  a lista ordenada por `ordem`; `ordem` 1-based e única por projeto.
- **C-4** `[T]` Geração de enredo: Ollama fake com JSON válido → `enredo` salvo no
  projeto; `GET /api/projetos/:id/cenas` devolve as cenas criada em ordem;
  Ollama fake com JSON inválido (ex.: cena sem `descricao`) → job `erro` com
  `mensagem` (pt-BR) + `sugestao` (padrão F0 C-8).
- **C-5** `[T]` Job de gerar enredo: registrado na fila com `prioridade: "interativo"`;
  o client SSE recebe `job_atualizado` para cada transição de status
  (pendente → executando → concluido/erro).
- **C-6** `[V]` Tela "Projetos": lista com título e modelo de cada projeto;
  botão "Novo Projeto" abre formulário com campos (título, modelo,
  duração, nº cenas, personagens nome+visual); ao submeter: job inicia e
  a barra global mostra o progresso ao vivo.
- **C-7** `[V]` Tela "Detalhe do Projeto": mostra personagens (nome + visual),
  texto do enredo (quando gerado), lista de cenas (ordem, descrição, seed, duração);
  botão "Regenerar" reexecuta a geração e substitui as cenas.
- **C-8** `[T]` Contratos zod F1: título < 2 chars → rejeição citando `titulo`;
  personagem sem `nome` → rejeição citando `nome`; enredo com `cenas: []` → rejeição
  citando `cenas`; cena com `ordem: 0` → rejeição citando `cenas[0].ordem`;
  chave desconhecida em qualquer esquema → rejeição (strict, D-1).

## Riscos e dúvidas em aberto
- **Ollama não responde JSON:** alguns modelos devolvem texto bruto mesmo com prompt
  instruindo JSON → o handler deve tratar como falha e sugerir: "Use um modelo de
  linguagem (não de visão) para gerar o enredo."
- **Janela de contexto:** muitos personagens + `num_cenas` alto pode exceder a janela
  do Ollama local → aviso opcional na UI ("O enredo pode ser truncado") sem bloquear
  o request.
- **Estilos (LoRAs):** o campo `estilo` é livre em F1; a validação de existência do
  arquivo/LoRA é de F2 (a UI pode mostrar um placeholder de orientação).
