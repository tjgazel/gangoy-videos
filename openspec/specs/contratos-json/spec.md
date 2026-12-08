# contratos-json Specification

## Purpose
Contratos zod strict para os JSON trocados entre o Node e os processos externos (saída de job).

## Requirements

### Requirement: Validação zod dos JSON de saída de job
O sistema SHALL validar com zod `strict` o JSON de saída de job, rejeitando JSON inválido com o caminho do erro claro e aceitando JSON válido.

#### Scenario: Rejeição e aceitação (C-11, teste automatizado)
- **WHEN** um JSON de saída de job é validado contra o esquema
- **THEN** um JSON inválido é rejeitado citando o caminho do campo com erro, e um JSON válido é aceito

### Requirement: Contratos zod de projeto, personagem, cena e enredo
Os contratos de projeto, personagem, cena e resposta de enredo SHALL ser `strict` e SHALL rejeitar entrada inválida citando o caminho do campo, inclusive chaves desconhecidas.

#### Scenario: Rejeições com caminho do erro (F1 C-8, teste automatizado)
- **WHEN** são validados: título com menos de 2 caracteres; personagem sem `nome`; enredo com `cenas: []`; cena com `ordem: 0`; e uma chave desconhecida em qualquer esquema
- **THEN** cada caso é rejeitado citando, respectivamente, `titulo`, `nome`, `cenas`, `cenas[0].ordem` e a chave desconhecida

### Requirement: Contratos de resposta compartilhados
As respostas de Projeto (com `alias`), Personagem, Cena, estado de render, estado de voz, Job e Erro SHALL ter um único contrato zod `strict` compartilhado, do qual o frontend deriva os tipos e contra o qual o backend é verificado. A resposta real de cada rota correspondente SHALL ser aceita pelo contrato.

#### Scenario: Resposta real das rotas valida contra o contrato (teste automatizado)
- **WHEN** o teste sobe o servidor com fakes, cria um projeto com personagem e cenas e chama as rotas de projeto, personagens, cenas, estado de render, estado de voz, jobs e uma rota que falha
- **THEN** cada corpo é aceito pelo contrato correspondente, incluindo `alias` no projeto, `imagem` e `video` booleanos por cena no estado de render e `cenas` com `ordem`, `status` e `audio` no estado de voz

#### Scenario: Campo a mais é detectado (teste automatizado)
- **WHEN** um corpo de resposta traz uma chave que o contrato não declara
- **THEN** o contrato rejeita o corpo citando a chave desconhecida
