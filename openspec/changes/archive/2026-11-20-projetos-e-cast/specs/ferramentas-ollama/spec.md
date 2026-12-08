## ADDED Requirements

### Requirement: Modelos Ollama para o seletor
`GET /api/ollama/modelos` SHALL devolver `{ modelos: [{ nome, tamanho_bytes }] }` com os modelos instalados no Ollama, ordenados por nome. Com o Ollama sem responder, SHALL responder 503 no formato de erro padrão, com `erro` e `sugestao` em pt-BR orientando a ligar o Ollama. Ollama ligado sem modelos SHALL responder 200 com lista vazia.

#### Scenario: Ollama com modelos (teste automatizado)
- **WHEN** um Ollama fake devolve dois modelos em `/api/tags`
- **THEN** a resposta é 200 com os dois nomes, em ordem alfabética

#### Scenario: Ollama desligado (teste automatizado)
- **WHEN** a rota é chamada sem Ollama respondendo
- **THEN** a resposta é 503 com `erro` e `sugestao` em pt-BR
