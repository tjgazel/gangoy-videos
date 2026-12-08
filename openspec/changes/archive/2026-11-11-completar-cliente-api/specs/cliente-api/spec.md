# Spec Delta

## Purpose

Cliente de API do frontend (módulo `api.ts`) que expõe uma função tipada para cada endpoint que as telas consomem, com o método, o caminho e o formato de resposta corretos, de modo que todo import de telas, stores e router tenha correspondente exportado e o boot não quebre.

## ADDED Requirements

### Requirement: Funções de tema no cliente

O cliente SHALL expor `obter_tema` (que consulta `GET /api/tema` e devolve `{ tema }`) e `definir_tema` (que envia `PUT /api/tema` com `{ tema }` e devolve `{ tema }`), com `tema` tipado como `"claro" | "escuro"`.

#### Scenario: Ler e gravar o tema (teste automatizado)

- **WHEN** `definir_tema("escuro")` é chamada e, em seguida, `obter_tema()`
- **THEN** `definir_tema` envia `PUT /api/tema` com corpo `{ tema: "escuro" }` e `obter_tema` devolve `tema` igual a `"escuro"`

### Requirement: Funções de projeto no cliente

O cliente SHALL expor `listar_projetos` (`GET /api/projetos` → array de `Projeto`), `criar_projeto` (`POST /api/projetos` com o corpo do formulário → o `Projeto` criado) e `atualizar_projeto` (`PUT /api/projetos/:id` com o corpo completo → o `Projeto` atualizado).

#### Scenario: Criar projeto devolve o id para os personagens (teste automatizado)

- **WHEN** `criar_projeto` recebe `{ titulo, descricao, modelo, resolucao, duracao_cena_s, num_cenas }`
- **THEN** o cliente envia `POST /api/projetos` com esses campos e devolve um objeto com `id` que `criar_personagem` pode usar

#### Scenario: Atualizar o modo de voz do projeto (teste automatizado)

- **WHEN** `atualizar_projeto(id, corpo)` recebe um corpo com `modo_voz` e `voz_narrador` além de título e modelo
- **THEN** o cliente envia `PUT /api/projetos/:id` com o corpo completo e devolve o `Projeto` salvo

### Requirement: Funções de personagem no cliente

O cliente SHALL expor `criar_personagem` (`POST /api/projetos/:id/personagens` com `{ nome, descricao_visual }` e `voz` opcional → o `Personagem` criado) e `atualizar_voz_personagem` (`PUT /api/projetos/:id/personagens/:personagemId` com `{ voz }` → o `Personagem` atualizado).

#### Scenario: Criar personagem após o projeto (teste automatizado)

- **WHEN** `criar_personagem(projetoId, { nome, descricao_visual })` é chamada
- **THEN** o cliente envia `POST /api/projetos/:id/personagens` com esses campos e devolve um `Personagem` com `id`

#### Scenario: Trocar a voz de um personagem (teste automatizado)

- **WHEN** `atualizar_voz_personagem(projetoId, personagemId, voz)` é chamada
- **THEN** o cliente envia `PUT /api/projetos/:id/personagens/:personagemId` com `{ voz }` e devolve o `Personagem` com a nova voz

### Requirement: Funções de ferramentas e tipo StatusFerramenta no cliente

O cliente SHALL expor `obter_ferramentas` (`GET /api/ferramentas` → array de `StatusFerramenta`), `acao_ferramenta` (`POST /api/ferramentas/:nome/:acao` com `acao` em `"verificar" | "instalar"` → a `StatusFerramenta` resultante) e o tipo `StatusFerramenta` com `nome`, `rotulo`, `estado` (`"ok" | "ausente" | "falha"`), `mensagem` e `versao`.

#### Scenario: Painel carrega os status das ferramentas (verificação na tela)

- **WHEN** a tela Ferramentas monta e chama `obter_ferramentas`
- **THEN** cada item exibido tem `rotulo`, `estado` e `mensagem`, e o chip reflete o `estado`

#### Scenario: Ação instalar em ferramenta desconhecida (teste automatizado)

- **WHEN** `acao_ferramenta(nome, "instalar")` recebe um `nome` fora do conjunto conhecido
- **THEN** o cliente propaga o erro de 404 com a mensagem em pt-BR devolvida pela API

### Requirement: Função de LoRAs no cliente

O cliente SHALL expor `listar_loras` (`GET /api/loras` → a lista de LoRAs do ComfyUI), devolvendo lista vazia quando o ComfyUI está fora, conforme a resposta da API.

#### Scenario: Tela de render carrega os estilos (verificação na tela)

- **WHEN** a tela Render monta e chama `listar_loras`
- **THEN** a lista de estilos exibida corresponde aos valores devolvidos pela API (vazia se o ComfyUI está ausente)

### Requirement: Função de renderização no cliente

O cliente SHALL expor `renderizar_tudo` (`POST /api/render/:id` com opções `{ estilo?, duracao_s? }`), devolvendo sucesso quando todas as cenas renderizam e propagando o erro de 422 (com `erro`, `sugestao` e a cena onde parou) quando uma cena falha.

#### Scenario: Renderizar todas as cenas (teste automatizado)

- **WHEN** `renderizar_tudo(id, { estilo, duracao_s })` é chamada e todas as cenas concluem
- **THEN** o cliente envia `POST /api/render/:id` com essas opções e devolve `{ ok: true, cenas }`

#### Scenario: Cena interrompida propaga ErroApi (teste automatizado)

- **WHEN** o backend responde 422 com `erro`, `sugestao` e `interrompida_na_cena`
- **THEN** o cliente lança `ErroApi` com a mensagem e a sugestão preservadas

### Requirement: Funções de voz e tipos Voz e EstadoVoz no cliente

O cliente SHALL expor `listar_vozes` (`GET /api/vozes` → array de `Voz`), `sintetizar_vozes` (`POST /api/voz/:id` → sucesso por projeto) e `sintetizar_voz_cena` (`POST /api/voz/:id/cena/:ordem` → sucesso por cena), além dos tipos `Voz` (`id` e nome amigável) e `EstadoVoz` (`alias` e `cenas` com `ordem`, `status` e `audio`).

#### Scenario: Tela de voz carrega as vozes disponíveis (verificação na tela)

- **WHEN** a tela Voz monta e chama `listar_vozes`
- **THEN** os seletores de voz recebem itens com `id`, usando o primeiro como padrão

#### Scenario: Sintetizar uma cena (teste automatizado)

- **WHEN** `sintetizar_voz_cena(projetoId, ordem)` é chamada
- **THEN** o cliente envia `POST /api/voz/:id/cena/:ordem` e devolve sucesso; ordem inválida propaga o erro de 400 em pt-BR

### Requirement: Grafo de módulos do boot completo

O módulo `api.ts` SHALL exportar todos os nomes importados por telas, stores e router, de modo que o grafo de módulos ESM resuelva e a aplicação inicie sem erro de export ausente.

#### Scenario: Boot sem export ausente (verificação na tela)

- **WHEN** o app abre a tela inicial com o servidor no ar
- **THEN** não aparece no console `does not provide an export named` e a tela inicial carrega
