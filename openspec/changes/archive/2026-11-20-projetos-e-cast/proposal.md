# Proposal

## Why

Criar um projeto ainda pede ao usuário o que só o modelo sabe decidir: modelo Ollama em
texto livre, número de cenas e duração por cena. Além disso, o cast é fechado
(`enredo.ts:169-181`), e depois de criar o app volta para a lista (`novo_projeto.vue:213`).
Esta é a change 7 do roadmap (`docs/003-reanalise/roadmap.md`). Ela absorve C1 a C5 da
change `modelo-decide-estrutura`, que fica substituída: o usuário define a ideia, o modelo
decide a estrutura e o usuário pode editar o cast depois.

## What Changes

- **Grade de projetos:** a tela Projetos vira uma grade de cards. Cada card tem a barra de
  6 etapas (`GET /api/projetos/:id/pipeline`). A tela ganha busca por título e um estado
  vazio com chamada para criar o primeiro projeto.
- **Wizard "Novo projeto" em 2 passos:**
  - **Ideia:** título, lore/premissa em `v-textarea` e personagens-semente opcionais (só o
    nome);
  - **Técnica:** `v-select` com os modelos Ollama instalados, resolução e estilo.
  - Saem do formulário o número de cenas e a duração. Ao criar, o app abre
    `/projetos/:id/roteiro` com a geração do enredo já enfileirada.
- **`GET /api/ollama/modelos`:** lista os modelos instalados. Com o Ollama desligado,
  responde `503` com `erro` e `sugestao`.
- **O modelo decide a estrutura:**
  - o número de cenas, até um teto de segurança configurável;
  - a duração de cada cena, de 3 a 6 s (nova coluna `cenas.duracao_s`, migration `012`).
    O render usa a duração da cena.
- **Personagens como semente:**
  - o modelo descreve o visual e o gênero e pode criar personagens novos;
  - a re-geração só adiciona, nunca sobrescreve;
  - renomear preserva o seed;
  - personagem novo ganha voz por round-robin que respeita o gênero;
  - novas colunas `genero` e `origem` (migration `013`).
- **A etapa Personagens fica editável:** nome, descrição visual, gênero e voz
  (`PATCH /api/personagens/:id`), com o botão "Adicionar" e a indicação de origem
  (usuário ou modelo).
- **Geração do enredo pelo executor:** `POST /api/projetos/:id/gerar-enredo` passa a
  responder `202` com o job, no formato das rotas da change 3. **BREAKING** para quem lia o
  enredo na resposta.
- **A change `modelo-decide-estrutura` é marcada como SUBSTITUÍDA** no seu `proposal.md`.

## Capabilities

### New Capabilities
- Nenhuma.

### Modified Capabilities
- `telas-projeto`: grade de projetos, wizard de criação e etapa Personagens editável.
- `enredo-cenas`: o modelo decide o número de cenas, a duração e o cast; a geração passa
  pelo executor.
- `personagens`: semente, gênero, origem, edição por `PATCH` e preservação do seed.
- `voz-tts`: gênero da voz e round-robin por gênero.
- `ferramentas-ollama`: rota de modelos para o seletor, com erro quando o Ollama está
  desligado.
- `cliente-api`: funções de modelos Ollama, de edição de personagem e de enfileirar o
  enredo.

## Impact

- **Backend:**
  - `backend/modulos/enredo.ts`, `personagens.ts`, `voz.ts`, `job_enredo.ts`,
    `servico_estado_projeto.ts`;
  - o executor da change 3;
  - as rotas de personagens, de enredo e a nova rota de Ollama;
  - migrations `012` e `013`.
- **Contratos:** personagem, cena e enredo em `compartilhado/contratos/`.
- **Frontend:**
  - `telas/projetos.vue`, `telas/novo_projeto.vue`, `telas/projeto/etapa_roteiro.vue` e
    `etapa_personagens.vue`;
  - `stores/projeto_atual.ts`, `api.ts`;
  - novos componentes de card, barra de etapas, passos do wizard e card de personagem.
- **Fora do escopo:**
  - episódios e upload de documento (C0 e C6, change 10 `episodios-e-documento`);
  - migração de workspace;
  - avatar com imagem (usa a inicial do nome, sem `previa_midia`);
  - remover a rota antiga `GET /api/modelos`.
