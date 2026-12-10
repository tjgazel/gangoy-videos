## MODIFIED Requirements

### Requirement: Sincronização sob pedido
`POST /api/projetos/:id/traduzir` com `alvo` (`personagem` | `cena`), `chave` (id ou ordem), `campo` (`visual` | `movimento`) e `direcao` (`pt_en` | `en_pt`) SHALL enfileirar o job Ollama interativo `traduzir_campo` e responder 202; origem vazia SHALL dar 400. O job SHALL traduzir o lado de origem gravado pelo modelo de IA do sistema, mantendo os nomes próprios, e gravar o lado de destino e o hash do par.

#### Scenario: Português para inglês (teste automatizado)
- **WHEN** a cena 3 tem `prompt_visual_pt` "menina correndo na praia" e o cliente pede `pt_en`, e o Ollama fake devolve "girl running on the beach"
- **THEN** o `prompt_visual` da cena 3 é "girl running on the beach", o `prompt_visual_pt` não muda e o par fica em dia

#### Scenario: Inglês para português (teste automatizado)
- **WHEN** o cliente pede `en_pt` na ficha da Lia
- **THEN** só a `descricao_visual` muda

#### Scenario: Sincronizar na tela (verificação na tela)
- **WHEN** o usuário edita o campo em português de uma ficha, salva e clica em "Traduzir →"
- **THEN** o campo em inglês mostra a tradução depois do job, e o aviso "Tradução desatualizada" some
