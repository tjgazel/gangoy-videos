## MODIFIED Requirements

### Requirement: Servidor organizado por funcionalidade
Todo arquivo `.ts` do servidor SHALL ficar numa pasta de primeiro nível de `backend/` que seja uma funcionalidade conhecida (`canais`, `projetos`, `roteiro`, `documento`, `traducao`, `personagens`, `voz`, `midia`, `montagem`, `linha_do_tempo`, `referencias`, `radar`, `modelos`, `comfyui`, `ollama`, `fila`, `sistema`, `ferramentas`, `provedores`, `formatos`, `pacote`) ou o `nucleo`. Nenhum arquivo SHALL ficar solto em `backend/` nem em subpastas dessas pastas.

#### Scenario: Varredura das pastas do servidor (teste automatizado)
- **WHEN** o teste lista os arquivos de `backend/`
- **THEN** cada arquivo está em `backend/<pasta>/<arquivo>.ts`, com `<pasta>` na lista combinada, e não existem `backend/modulos/`, `backend/rotas/` nem `backend/contratos/`

#### Scenario: Pasta vazia ou desconhecida (teste automatizado)
- **WHEN** o teste compara as pastas de `backend/` com a lista combinada
- **THEN** as duas listas são iguais: nenhuma pasta da lista está vazia e nenhuma pasta fora da lista existe
