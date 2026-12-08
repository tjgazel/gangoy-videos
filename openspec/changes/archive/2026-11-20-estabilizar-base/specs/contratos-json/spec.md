## ADDED Requirements

### Requirement: Contratos de resposta compartilhados
As respostas de Projeto (com `alias`), Personagem, Cena, estado de render, estado de voz, Job e Erro SHALL ter um único contrato zod `strict` compartilhado, do qual o frontend deriva os tipos e contra o qual o backend é verificado. A resposta real de cada rota correspondente SHALL ser aceita pelo contrato.

#### Scenario: Resposta real das rotas valida contra o contrato (teste automatizado)
- **WHEN** o teste sobe o servidor com fakes, cria um projeto com personagem e cenas e chama as rotas de projeto, personagens, cenas, estado de render, estado de voz, jobs e uma rota que falha
- **THEN** cada corpo é aceito pelo contrato correspondente, incluindo `alias` no projeto, `imagem` e `video` booleanos por cena no estado de render e `cenas` com `ordem`, `status` e `audio` no estado de voz

#### Scenario: Campo a mais é detectado (teste automatizado)
- **WHEN** um corpo de resposta traz uma chave que o contrato não declara
- **THEN** o contrato rejeita o corpo citando a chave desconhecida
