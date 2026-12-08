## ADDED Requirements

### Requirement: Listagem de modelos instalados
`GET /api/modelos` SHALL devolver os modelos Ollama instalados, e SHALL responder 200 com lista vazia quando o Ollama estiver ausente ou mudo, nunca 500.

#### Scenario: Ollama ausente (F1 DT-9, teste automatizado)
- **WHEN** `GET /api/modelos` é chamado sem Ollama respondendo
- **THEN** a resposta é 200 com lista vazia
