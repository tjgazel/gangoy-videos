## ADDED Requirements

### Requirement: Funções de fila no cliente
O cliente SHALL expor `listar_jobs` (`GET /api/jobs`), `cancelar_job` (`POST /api/jobs/:id/cancelar`) e `retomar_job` (`POST /api/jobs/:id/retomar`), tipados pelo contrato `Job` de `compartilhado/contratos/job.ts`, e `exportar_mp4` (`POST /api/exportar/:id`) passa a devolver `JobsEnfileirados`.

#### Scenario: Cancelar job (teste automatizado)
- **WHEN** `cancelar_job(id)` é chamada e o backend responde 409
- **THEN** o cliente envia `POST /api/jobs/:id/cancelar` e lança `ErroApi` com a mensagem em pt-BR

## MODIFIED Requirements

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
