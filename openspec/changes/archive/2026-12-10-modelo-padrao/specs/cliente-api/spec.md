## MODIFIED Requirements

### Requirement: Função de modelos Ollama no cliente
O cliente SHALL expor `listar_modelos_ollama` (`GET /api/ollama/modelos` → `{ modelos: [{ nome, tamanho_bytes, cabe_na_vram }], escolhido, escolhido_instalado, sugerido, vram_total_gb }`) e `definir_modelo_ollama(modelo)` (`PUT /api/ollama/modelo` → o mesmo objeto), lançando `ErroApi` com `sugestao` quando a API responder 503 ou 422.

#### Scenario: Ollama desligado no cliente (teste automatizado)
- **WHEN** `listar_modelos_ollama()` recebe 503 com `erro` e `sugestao`
- **THEN** lança `ErroApi` com a mesma `sugestao`

#### Scenario: Gravar o modelo pelo cliente (teste automatizado)
- **WHEN** `definir_modelo_ollama("modelo-a")` é chamado
- **THEN** o cliente envia `PUT /api/ollama/modelo` com `{ "modelo": "modelo-a" }` e devolve o objeto com `escolhido` igual a `modelo-a`
