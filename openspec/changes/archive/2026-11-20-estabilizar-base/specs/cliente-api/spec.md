## ADDED Requirements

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
