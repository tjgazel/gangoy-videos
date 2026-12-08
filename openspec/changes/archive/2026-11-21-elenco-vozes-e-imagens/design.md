# Design

## Context

- **Modo de voz:** `modo_voz` é aceito na criação, com padrão `narrado`
  (`backend/contratos/esquema_projeto.ts:21`), mas o wizard não envia o campo
  (`frontend/src/telas/novo_projeto.vue`). Quem resolve a voz de cada cena é `resolver_voz`
  (`backend/modulos/voz.ts:36-48`).
- **Limpeza:** `limpar_fala` só tira o prefixo "Nome:" e as aspas (`enredo.ts:172-195`), e a
  normalização da fase 2 fica em `normalizar_cena_episodio` (`enredo.ts:~780`).
- **Cast:** a fase 1 pede só personagens novos ou sem visual (`enredo.ts:82,527`). O
  `planejar_cast` só acrescenta personagens e completa as sementes vazias (`enredo.ts:226-240`).
- **Imagem:** `montar_prompt_cena` acha os presentes pelo falante ou por nome no texto
  (`backend/modulos/prompt_cena.ts:105-116`), e o seed vem do personagem principal (`:114`).
- **Divisão de fala:** `dividir_cena_episodio` copia `descricao` e `prompt_visual`
  (`enredo.ts:875-884`).
- **Montagem:** `montagem_timeline.vue` mostra uma lista plana.

## Goals / Non-Goals

**Goals:** voz certa por personagem desde a criação; a voz lê só a fala; personagens com
visual e gênero; imagem com quem está na cena; nada de imagens repetidas; Montagem organizada
por episódio.

**Non-Goals:** ver "Fora do escopo" no proposal.

## Decisions

**D1. Modo de voz no wizard.**
- O passo Técnica ganha um seletor "Vozes", com as opções "Um narrador" (`narrado`) e "Uma voz
  por personagem" (`personagens`).
- O padrão vem de um `computed`: `personagens` quando há semente ou documento, `narrado` nos
  outros casos. Se o usuário mexer no seletor, a escolha dele prevalece.
- O wizard envia `modo_voz` no `criar_projeto`. O backend não muda.

**D2. Limpeza da fala, uma função só.**
- `limpar_rubrica(texto)` é pura e fica em `backend/modulos/fala.ts`. Ela:
  1. tira travessões e meia-riscas (`—`, `–`, `-` seguido de espaço) do início;
  2. corta o trecho a partir de um travessão seguido de verbo de elocução, nas formas
     "— disse ela", ", disse Bia", "— perguntou Davi, baixinho". A lista de verbos é fechada:
     disse, falou, perguntou, respondeu, gritou, sussurrou, murmurou, exclamou, contou, pediu,
     explicou, continuou, completou, retrucou;
  3. normaliza os espaços e a pontuação final.
- A função roda em dois lugares: em `normalizar_cena_episodio` e `limpar_fala`, ao gravar; e em
  `job_sintetizar_voz`, antes do TTS, para as cenas antigas.
- Não mexe na fala do narrador quando ela não tem travessão. "Ele disse que ia chover" fica
  como está.

Alternativa descartada: *pedir ao modelo que limpe.* Ele erra com texto de documento, e a
regra determinística dá para testar.

**D3. Elenco completo e presentes.**
- **Fase 1:** o prompt pede em `personagens` todos os que falam ou aparecem, cada um com
  `descricao_visual` e `genero`. Para quem já existe, o modelo repete a ficha atual e o app
  ignora (o `planejar_cast` já só acrescenta).
- **Fase 2:** o `esquema_episodio` aceita `personagens?` (novos, no mesmo formato) e, na cena,
  `presentes?: string[]` (até 4 nomes). O `planejar_cast` da fase 2 cria esses personagens com
  visual e gênero, e a voz vem pelo rodízio por gênero.
- **Banco:** a migration 018 cria `cenas.presentes TEXT` (array em JSON). O valor gravado só
  guarda nomes que existem no cast depois do sync; o falante sempre entra quando é personagem.
- **Imagem:** `montar_prompt_cena` usa `presentes` quando a coluna não é nula. Com a coluna
  nula, nas cenas antigas, mantém a regra atual (falante mais nomes no texto).

**D4. Variação nas partes de uma fala dividida.**
- A migration 018 cria `cenas.variacao INTEGER NOT NULL DEFAULT 0`. O `dividir_cena_episodio`
  grava 0, 1, 2… nas partes.
- O seed numérico é `(seed_base + variacao × 7919) mod 2^48`. O prompt ganha um enquadramento
  pelo índice, numa lista fixa: `["", "close-up shot", "medium shot", "over-the-shoulder shot",
  "wide shot"]`. A variação 0 não muda nada.
- Com isso, a mesma cena continua determinística.

**D5. Linha do tempo por episódio.** `montagem_timeline.vue` recebe `episodios` (já vem em
`GET /montagem`). Com mais de um episódio, a lista vira grupos com cabeçalho "Episódio N ·
título". O componente `grupo_episodio.vue` é reaproveitado no modo de linha horizontal.

## Risks / Trade-offs

- **Limpeza agressiva demais:** a lista fechada de verbos e a exigência de travessão ou vírgula
  antes do verbo evitam cortar narração comum. Os casos ficam documentados nos testes.
- **Modelo que não devolve `presentes`:** a imagem cai na regra antiga, que continua valendo.
- **`variacao` em cenas antigas:** fica 0, e nada muda nas imagens já geradas.
