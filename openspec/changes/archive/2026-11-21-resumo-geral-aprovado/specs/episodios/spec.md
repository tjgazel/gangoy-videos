## MODIFIED Requirements

### Requirement: Cenas geradas por bloco em cadeia
Cada bloco de um episódio SHALL ser gerado por um job `gerar_cenas_episodio` próprio, com `referencia` `enredo:<projeto_id>:ep_<n>_b<k>`, na fila. O job SHALL gravar as cenas do bloco com `episodio = n` e `ordem` contínua a partir da maior `ordem` existente, SHALL atualizar `num_cenas` com o total de cenas do projeto e, ao concluir, SHALL enfileirar o bloco `k + 1` do mesmo episódio. Depois do último bloco, SHALL NOT enfileirar o episódio seguinte.

#### Scenario: Cadeia completa (teste automatizado)
- **WHEN** um plano aprovado tem 2 episódios com 2 momentos cada, o episódio 1 é gerado e o Ollama fake devolve 3 cenas por bloco
- **THEN** o projeto tem 6 cenas, todas do episódio 1, com `ordem` de 1 a 6; os jobs têm as referências `ep_1_b1` e `ep_1_b2`, e não há job do episódio 2

#### Scenario: Mais de 30 cenas no projeto (teste automatizado)
- **WHEN** três episódios aprovados são gerados um depois do outro, com 20 cenas cada
- **THEN** o projeto fica com `num_cenas` 60, sem erro de banco

### Requirement: Gerar de novo a partir de um episódio
`POST /api/projetos/:id/gerar-enredo/episodio/:n` SHALL apagar as cenas dos episódios de número maior ou igual a `n`, enfileirar só o bloco 1 do episódio `n` e responder `202 { jobs: [{ id, referencia }] }`. Os episódios depois de `n` SHALL ficar pendentes, sem regeração automática. Projeto sem plano SHALL dar 422; plano não aprovado, 409; episódio inexistente, 404; e episódio cujo anterior não tem cenas, 409 com mensagem em pt-BR.

#### Scenario: Recomeçar do episódio 2 (teste automatizado)
- **WHEN** um projeto com 3 episódios gerados recebe o pedido para o episódio 2
- **THEN** as cenas do episódio 1 continuam iguais, o episódio 2 é regerado com `ordem` contínua depois do episódio 1, e o episódio 3 fica sem cenas e sem job

#### Scenario: Episódio fora da ordem (teste automatizado)
- **WHEN** num plano aprovado só o episódio 1 tem cenas e o cliente pede o episódio 3
- **THEN** a resposta é 409 com mensagem citando o episódio 2, e nenhum job é criado

#### Scenario: Plano não aprovado (teste automatizado)
- **WHEN** um projeto com plano ainda não aprovado recebe o pedido para o episódio 1
- **THEN** a resposta é 409 com mensagem em pt-BR, e nenhum job é criado

#### Scenario: Botão no roteiro (verificação na tela)
- **WHEN** o episódio 1 está pronto e o usuário abre a etapa Roteiro
- **THEN** o episódio 1 tem "Gerar de novo este episódio" e o episódio 2 tem "Gerar este episódio", que gera só ele

### Requirement: Listagem de episódios
`GET /api/projetos/:id/episodios` SHALL devolver `episodios[]` em ordem de número e `plano_aprovado` (booleano). Cada item SHALL ter `numero`, `titulo`, `resumo`, `momentos` (lista; vazia com documento), `cenas`, `duracao_s`, `estado` (`pendente`, `andamento`, `pronto` ou `erro`, pelo último job `enredo:<id>:ep_<n>_b<k>` do episódio), `motivo` quando houver erro, `paginas` e `frases_faltando`. Projeto sem plano SHALL devolver um item, de número 1, com as cenas existentes.

#### Scenario: Estado por episódio (teste automatizado)
- **WHEN** o episódio 1 está gerado e o job do episódio 2 falhou
- **THEN** a listagem traz o episódio 1 `pronto`, com cenas e duração, e o episódio 2 em `erro`, com `motivo`

#### Scenario: Páginas do episódio (teste automatizado)
- **WHEN** um projeto com um PDF de rótulos "i", "ii", "1", "2"… tem o episódio 2 vindo das posições 19 a 25
- **THEN** a listagem traz o episódio 2 com `paginas` "17–23"; e num episódio de uma página só, `paginas` é só o número

#### Scenario: Plano e momentos na listagem (teste automatizado)
- **WHEN** um projeto sem documento tem um plano não aprovado com 2 episódios de 3 momentos
- **THEN** a listagem traz `plano_aprovado` false e cada episódio com os 3 momentos

## ADDED Requirements

### Requirement: Aprovação do plano
O projeto SHALL ter `plano_aprovado_em` (nulo até a aprovação). Gravar um plano novo SHALL zerar esse campo. `POST /api/projetos/:id/plano/aprovar` SHALL gravar o momento da aprovação e enfileirar só o bloco 1 do episódio 1, respondendo `202 { jobs }`. Sem plano SHALL dar 422; com job de enredo pendente ou executando, 409. Aprovar um plano já aprovado SHALL responder 200 sem criar job.

#### Scenario: Aprovar gera só o episódio 1 (teste automatizado)
- **WHEN** um plano com 3 episódios é aprovado e o Ollama fake responde
- **THEN** `plano_aprovado_em` fica preenchido, só o episódio 1 ganha cenas, e os episódios 2 e 3 ficam pendentes

#### Scenario: Plano novo pede aprovação de novo (teste automatizado)
- **WHEN** um projeto aprovado gera o plano outra vez
- **THEN** `plano_aprovado_em` volta a nulo e nenhum job de episódio é enfileirado

#### Scenario: Projetos antigos (teste automatizado)
- **WHEN** a migration roda num banco com um projeto que já tem cenas e outro só com plano
- **THEN** o primeiro fica com `plano_aprovado_em` preenchido e o segundo com nulo

### Requirement: Edição do plano
`PUT /api/projetos/:id/plano` SHALL aceitar `enredo` e `episodios[]` (`numero`, `titulo`, `resumo` e, sem documento, `momentos` de 1 a 8). Título e resumo SHALL ter pelo menos 1 caractere. Sem documento e antes da aprovação, a lista SHALL poder ganhar ou perder episódios (renumerados de 1 a N, até 20); com documento ou depois da aprovação, os números SHALL ser os mesmos de antes, e mudar a lista SHALL dar 409. Dados inválidos SHALL dar 400. As cenas SHALL ficar intactas.

#### Scenario: Editar e retomar depois (teste automatizado)
- **WHEN** o cliente salva um enredo novo e o título do episódio 2, e depois lê a listagem
- **THEN** a listagem traz o título novo, o enredo do projeto é o novo, e nada mais mudou

#### Scenario: Acrescentar e remover episódio (teste automatizado)
- **WHEN** num plano sem documento e não aprovado de 3 episódios, o cliente salva 4 episódios e depois 2
- **THEN** a tabela de episódios fica com 4 e depois com 2 itens, numerados a partir de 1, com os blocos tirados dos momentos

#### Scenario: Lista fixa com documento (teste automatizado)
- **WHEN** num projeto com documento o cliente salva um episódio a mais
- **THEN** a resposta é 409 com mensagem em pt-BR, e o plano continua como estava
