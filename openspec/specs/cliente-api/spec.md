# cliente-api Specification

## Purpose
Cliente de API do frontend (módulo `api.ts`) que expõe uma função tipada para cada endpoint que as telas consomem, com o método, o caminho e o formato de resposta corretos, de modo que todo import de telas, stores e router tenha correspondente exportado e o boot não quebre.

## Requirements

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

O cliente SHALL expor `renderizar_tudo` (`POST /api/render/:id` com opções `{ estilo?, duracao_s? }`) e `renderizar_cena` (`POST /api/render/:id/cena/:ordem`), devolvendo `JobsEnfileirados` (`{ jobs: [{ id, referencia }] }`, resposta 202) e propagando como `ErroApi` os erros síncronos de validação (400, 404, 422).

#### Scenario: Renderizar todas as cenas (teste automatizado)

- **WHEN** `renderizar_tudo(id, { estilo, duracao_s })` é chamada e o backend responde 202
- **THEN** o cliente envia `POST /api/render/:id` com essas opções e devolve `{ jobs }` com `id` e `referencia` de cada job

#### Scenario: Cena interrompida propaga ErroApi (teste automatizado)

- **WHEN** o backend responde 400 ou 422 de validação síncrona com `erro` e `sugestao` (a falha de uma cena durante a execução não chega mais nesta resposta: aparece no job)
- **THEN** o cliente lança `ErroApi` com a mensagem e a sugestão preservadas

### Requirement: Funções de voz e tipos Voz e EstadoVoz no cliente

O cliente SHALL expor `listar_vozes` (`GET /api/vozes` → array de `Voz`), `sintetizar_vozes` (`POST /api/voz/:id` → `JobsEnfileirados`) e `sintetizar_voz_cena` (`POST /api/voz/:id/cena/:ordem` → `JobsEnfileirados` com um job), além dos tipos `Voz` (`id` e nome amigável) e `EstadoVoz` (`alias` e `cenas` com `ordem`, `status` e `audio`).

#### Scenario: Tela de voz carrega as vozes disponíveis (verificação na tela)

- **WHEN** a etapa Voz monta e chama `listar_vozes`
- **THEN** os seletores de voz recebem itens com `id`, usando o primeiro como padrão

#### Scenario: Sintetizar uma cena (teste automatizado)

- **WHEN** `sintetizar_voz_cena(projetoId, ordem)` é chamada
- **THEN** o cliente envia `POST /api/voz/:id/cena/:ordem` e devolve `{ jobs }` com um job de referência `voz:<id>:cena_<ordem>`; ordem inválida propaga o erro de 400 em pt-BR

### Requirement: Grafo de módulos do boot completo

O módulo `api.ts` SHALL exportar todos os nomes importados por telas, stores e router, de modo que o grafo de módulos ESM resuelva e a aplicação inicie sem erro de export ausente.

#### Scenario: Boot sem export ausente (verificação na tela)

- **WHEN** o app abre a tela inicial com o servidor no ar
- **THEN** não aparece no console `does not provide an export named` e a tela inicial carrega

### Requirement: Base única da API no cliente
O endereço da API SHALL ser definido em um único módulo de configuração do frontend, e toda chamada HTTP de telas e stores SHALL passar pelo cliente `api.ts`, inclusive jobs, retomada de job, recursos e workspace. Telas e stores SHALL NOT chamar `fetch` diretamente.

#### Scenario: Nenhum fetch cru fora do cliente (teste automatizado)
- **WHEN** o teste varre `frontend/src` procurando `fetch(` e endereços `127.0.` fora de `api.ts` e do módulo de configuração
- **THEN** nenhuma ocorrência é encontrada

#### Scenario: Funções novas usam a base única (teste automatizado)
- **WHEN** `listar_jobs`, `retomar_job`, `obter_recursos`, `obter_workspace` e `definir_workspace` são chamadas com `fetch` simulado
- **THEN** cada uma chama a rota correta sob a base configurada e devolve o corpo tipado

### Requirement: ErroApi com todos os campos do erro
O cliente SHALL lançar `ErroApi` em resposta não-2xx preservando `erro`, `sugestao`, `problemas`, `faltantes` (lista de números de cena) e `interrompida_na_cena` quando vierem no corpo. Os tipos de resposta do cliente SHALL ser os dos contratos compartilhados.

#### Scenario: Render interrompida repassa a cena (teste automatizado)
- **WHEN** o backend responde 422 com `erro`, `sugestao` e `interrompida_na_cena: 3`
- **THEN** o `ErroApi` lançado tem `interrompida_na_cena === 3` e a sugestão preservada

#### Scenario: Export sem vídeos repassa faltantes numéricos (teste automatizado)
- **WHEN** o backend responde 422 com `faltantes: [2, 4]`
- **THEN** o `ErroApi` lançado tem `faltantes` igual a `[2, 4]` (números)

#### Scenario: Validação repassa problemas (teste automatizado)
- **WHEN** o backend responde 400 com `problemas`
- **THEN** o `ErroApi` lançado tem os mesmos `problemas`

### Requirement: Funções de fila no cliente
O cliente SHALL expor `listar_jobs` (`GET /api/jobs`), `cancelar_job` (`POST /api/jobs/:id/cancelar`) e `retomar_job` (`POST /api/jobs/:id/retomar`), tipados pelo contrato `Job` de `compartilhado/contratos/job.ts`, e `exportar_mp4` (`POST /api/exportar/:id`) passa a devolver `JobsEnfileirados`.

#### Scenario: Cancelar job (teste automatizado)
- **WHEN** `cancelar_job(id)` é chamada e o backend responde 409
- **THEN** o cliente envia `POST /api/jobs/:id/cancelar` e lança `ErroApi` com a mensagem em pt-BR

### Requirement: Função de edição de personagem no cliente
O cliente SHALL expor `atualizar_personagem` (`PATCH /api/personagens/:id` com `{ nome?, descricao_visual?, genero?, voz? }` → o `Personagem` atualizado). Os tipos `Personagem` (com `genero` e `origem`) e `Cena` (com `duracao_s`) SHALL vir dos contratos compartilhados.

#### Scenario: Editar personagem (teste automatizado)
- **WHEN** `atualizar_personagem(id, { nome: "Bia" })` é chamada
- **THEN** o cliente envia `PATCH /api/personagens/:id` com esse corpo e devolve o `Personagem` com o nome novo

### Requirement: Função de modelos Ollama no cliente
O cliente SHALL expor `listar_modelos_ollama` (`GET /api/ollama/modelos` → array de `{ nome, tamanho_bytes }`), lançando `ErroApi` com `sugestao` quando a API responder 503.

#### Scenario: Ollama desligado no cliente (teste automatizado)
- **WHEN** `listar_modelos_ollama()` recebe 503 com `erro` e `sugestao`
- **THEN** lança `ErroApi` com a mesma `sugestao`

### Requirement: Função de enfileirar enredo no cliente
O cliente SHALL expor `gerar_enredo` (`POST /api/projetos/:id/gerar-enredo` → `{ jobs: [{ id, referencia }] }`).

#### Scenario: Enfileirar enredo (teste automatizado)
- **WHEN** `gerar_enredo(id)` é chamada
- **THEN** o cliente envia o `POST` e devolve os jobs com `referencia` `enredo:<id>:final`

### Requirement: Token de sessão nas chamadas do cliente
O cliente SHALL enviar o token de sessão no header `X-Gangoy-Token` em toda chamada feita por `api.ts`. As URLs da stream de eventos e da mídia SHALL levar o token no parâmetro de query `t`, preservando os parâmetros já existentes.

#### Scenario: Header em toda chamada (teste automatizado)
- **WHEN** `listar_projetos` e `excluir_projeto` são chamadas com `fetch` simulado e token `X`
- **THEN** as duas requisições levam `X-Gangoy-Token: X` e os headers originais (como `Content-Type`)

#### Scenario: URL de mídia com token (teste automatizado)
- **WHEN** `url_midia('p1', 'cena_1/imagem.png', 5)` é chamada com token `X`
- **THEN** a URL termina com `?v=5&t=X`

#### Scenario: Stream de eventos com token (teste automatizado)
- **WHEN** a store da fila abre a stream com token `X`
- **THEN** o `EventSource` é criado com a URL `<base>/api/eventos?t=X`

### Requirement: Funções de documento e episódio no cliente
O `frontend/src/api.ts` SHALL ter:
- `enviar_documento(id, arquivo: File)`: POST cru, com o nome do arquivo na query;
- `remover_documento(id)`;
- `regerar_a_partir_do_episodio(id, n)`;
- `listar_episodios(id)`.

A função `exportar_mp4(id, episodio?)` SHALL aceitar o episódio. Todas SHALL passar pela base única e pelo token de sessão, e SHALL lançar `ErroApi` com `erro` e `sugestao` em falha.

#### Scenario: Upload pelo cliente (teste automatizado)
- **WHEN** `enviar_documento` é chamado com um `File` `historia.pdf` e a API responde 422
- **THEN** a requisição vai para `/api/projetos/<id>/documento?nome=historia.pdf` com o corpo cru e o token, e a função lança `ErroApi` com a `sugestao`
