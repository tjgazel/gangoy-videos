## ADDED Requirements

### Requirement: Função de renderização de cena no cliente

O cliente SHALL expor `renderizar_cena` (`POST /api/render/:id/cena/:ordem`), devolvendo `JobsEnfileirados` (`{ jobs: [{ id, referencia }] }`, resposta 202) e propagando como `ErroApi` os erros síncronos de validação (400, 404, 422).

#### Scenario: Renderizar uma cena (teste automatizado)

- **WHEN** `renderizar_cena(id, ordem)` é chamada e o backend responde 202
- **THEN** o cliente envia `POST /api/render/:id/cena/:ordem` e devolve `{ jobs }` com `id` e `referencia` de cada job

#### Scenario: Cena interrompida propaga ErroApi (teste automatizado)

- **WHEN** o backend responde 400 ou 422 de validação síncrona com `erro` e `sugestao` (a falha de uma cena durante a execução não chega mais nesta resposta: aparece no job)
- **THEN** o cliente lança `ErroApi` com a mensagem e a sugestão preservadas

## REMOVED Requirements

### Requirement: Função de renderização no cliente
**Reason**: `renderizar_tudo` sai do cliente; nenhuma tela pede o render de todas as cenas de uma vez.
**Migration**: Ver o requisito "Função de renderização de cena no cliente" desta spec.

### Requirement: Função de LoRAs no cliente
**Reason**: `GET /api/loras` sai do app; a imagem usa sempre o Z-Image Turbo, sem LoRA nem estilo a escolher.
**Migration**: O estilo vem do visual do projeto (spec `visual-projeto`); os kits são lidos com `listar_kits` (spec `kits-modelos`).
