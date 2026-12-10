## REMOVED Requirements

### Requirement: Listagem de modelos instalados
**Reason**: `GET /api/modelos` sai do app; os modelos do Ollama ficam numa rota só.
**Migration**: Use `GET /api/ollama/modelos` (requisito "Modelos Ollama para o seletor" desta spec).
