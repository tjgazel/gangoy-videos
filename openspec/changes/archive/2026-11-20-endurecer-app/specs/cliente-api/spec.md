## ADDED Requirements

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
