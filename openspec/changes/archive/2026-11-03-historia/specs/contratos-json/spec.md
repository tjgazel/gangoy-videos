## ADDED Requirements

### Requirement: Contratos zod de projeto, personagem, cena e enredo
Os contratos de projeto, personagem, cena e resposta de enredo SHALL ser `strict` e SHALL rejeitar entrada inválida citando o caminho do campo, inclusive chaves desconhecidas.

#### Scenario: Rejeições com caminho do erro (F1 C-8, teste automatizado)
- **WHEN** são validados: título com menos de 2 caracteres; personagem sem `nome`; enredo com `cenas: []`; cena com `ordem: 0`; e uma chave desconhecida em qualquer esquema
- **THEN** cada caso é rejeitado citando, respectivamente, `titulo`, `nome`, `cenas`, `cenas[0].ordem` e a chave desconhecida
