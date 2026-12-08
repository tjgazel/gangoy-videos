## MODIFIED Requirements

### Requirement: Prompt do bloco
O prompt do bloco SHALL levar o resumo do episódio, o momento (ou o trecho do documento) do bloco, as últimas falas do bloco anterior, a duração alvo do bloco e, sob o título "Memória da história", a memória dos episódios concluídos antes dele, em ordem. Acima de 8.000 caracteres, as memórias mais antigas SHALL ser cortadas primeiro, mantendo a do episódio anterior inteira.

#### Scenario: Continuidade entre blocos (teste automatizado)
- **WHEN** o bloco 2 de um episódio é gerado depois do bloco 1
- **THEN** o prompt do bloco 2 contém o momento 2 e a última fala gravada no bloco 1

#### Scenario: Memória dos episódios anteriores (teste automatizado)
- **WHEN** os episódios 1 e 2 estão concluídos com memória e o episódio 3 é gerado
- **THEN** o prompt do bloco 1 do episódio 3 contém as duas memórias, a do 1 antes da do 2

#### Scenario: Memória longa cortada (teste automatizado)
- **WHEN** as memórias concluídas somam 12.000 caracteres
- **THEN** o trecho de memória do prompt tem no máximo 8.000 caracteres, e a memória do episódio anterior está inteira

### Requirement: Listagem de episódios
`GET /api/projetos/:id/episodios` SHALL devolver `episodios[]` em ordem de número e `plano_aprovado` (booleano). Cada item SHALL ter `numero`, `titulo`, `resumo`, `momentos` (lista; vazia com documento), `cenas`, `duracao_s`, `estado` (`pendente`, `andamento`, `pronto` ou `erro`, pelo último job `enredo:<id>:ep_<n>_b<k>` do episódio), `motivo` quando houver erro, `paginas`, `frases_faltando`, `concluido` (booleano), `memoria` (texto ou nulo) e `final` (`{ existe, desatualizado }` do vídeo final do episódio). Projeto sem plano SHALL devolver um item, de número 1, com as cenas existentes.

#### Scenario: Estado por episódio (teste automatizado)
- **WHEN** o episódio 1 está gerado e o job do episódio 2 falhou
- **THEN** a listagem traz o episódio 1 `pronto`, com cenas e duração, e o episódio 2 em `erro`, com `motivo`

#### Scenario: Páginas do episódio (teste automatizado)
- **WHEN** um projeto com um PDF de rótulos "i", "ii", "1", "2"… tem o episódio 2 vindo das posições 19 a 25
- **THEN** a listagem traz o episódio 2 com `paginas` "17–23"; e num episódio de uma página só, `paginas` é só o número

#### Scenario: Plano e momentos na listagem (teste automatizado)
- **WHEN** um projeto sem documento tem um plano não aprovado com 2 episódios de 3 momentos
- **THEN** a listagem traz `plano_aprovado` false e cada episódio com os 3 momentos

#### Scenario: Conclusão e vídeo final na listagem (teste automatizado)
- **WHEN** o episódio 1 está concluído com memória e o episódio 2 tem vídeo final mais velho que um áudio
- **THEN** a listagem traz o 1 com `concluido` true e a memória, e o 2 com `final.existe` true e `final.desatualizado` true

### Requirement: Gerar de novo a partir de um episódio
`POST /api/projetos/:id/gerar-enredo/episodio/:n` SHALL apagar as cenas dos episódios de número maior ou igual a `n`, desfazer a conclusão e apagar a memória desses episódios, enfileirar só o bloco 1 do episódio `n` e responder `202 { jobs: [{ id, referencia }] }`. Os episódios depois de `n` SHALL ficar pendentes, sem regeração automática. Projeto sem plano SHALL dar 422; plano não aprovado, 409; episódio inexistente, 404; e, com `n > 1`, episódio cujo anterior não está concluído, 409 com mensagem em pt-BR.

#### Scenario: Recomeçar do episódio 2 (teste automatizado)
- **WHEN** um projeto com 3 episódios gerados, o 1 e o 2 concluídos, recebe o pedido para o episódio 2
- **THEN** as cenas e a conclusão do episódio 1 continuam iguais, o episódio 2 é regerado com `ordem` contínua depois do episódio 1 e deixa de estar concluído, e o episódio 3 fica sem cenas e sem job

#### Scenario: Episódio fora da ordem (teste automatizado)
- **WHEN** num plano aprovado o episódio 1 tem cenas mas não está concluído, e o cliente pede o episódio 2
- **THEN** a resposta é 409 com mensagem citando a conclusão do episódio 1, e nenhum job é criado

#### Scenario: Plano não aprovado (teste automatizado)
- **WHEN** um projeto com plano ainda não aprovado recebe o pedido para o episódio 1
- **THEN** a resposta é 409 com mensagem em pt-BR, e nenhum job é criado

#### Scenario: Botão no roteiro (verificação na tela)
- **WHEN** o episódio 1 está concluído e o usuário abre a etapa Roteiro
- **THEN** o episódio 1 tem "Gerar de novo este episódio" e o episódio 2 tem "Gerar este episódio", que gera só ele

### Requirement: Edição do plano
`PUT /api/projetos/:id/plano` SHALL aceitar `enredo` e `episodios[]` (`numero`, `titulo`, `resumo` e, sem documento, `momentos` de 1 a 8). Título e resumo SHALL ter pelo menos 1 caractere. Sem documento, a lista SHALL poder ganhar ou perder episódios (renumerados de 1 a N, até 20) desde que os episódios com cenas fiquem com o mesmo número e na mesma posição; com documento, os números SHALL ser os mesmos de antes. Mudar a lista fora dessas regras SHALL dar 409. Dados inválidos SHALL dar 400. As cenas SHALL ficar intactas.

#### Scenario: Editar e retomar depois (teste automatizado)
- **WHEN** o cliente salva um enredo novo e o título do episódio 2, e depois lê a listagem
- **THEN** a listagem traz o título novo, o enredo do projeto é o novo, e nada mais mudou

#### Scenario: Acrescentar e remover episódio (teste automatizado)
- **WHEN** num plano sem documento e não aprovado de 3 episódios, o cliente salva 4 episódios e depois 2
- **THEN** a tabela de episódios fica com 4 e depois com 2 itens, numerados a partir de 1, com os blocos tirados dos momentos

#### Scenario: Lista fixa com documento (teste automatizado)
- **WHEN** num projeto com documento o cliente salva um episódio a mais
- **THEN** a resposta é 409 com mensagem em pt-BR, e o plano continua como estava

#### Scenario: Acrescentar depois do último gerado (teste automatizado)
- **WHEN** num plano aprovado sem documento o episódio 1 tem cenas e o cliente salva 4 episódios no lugar de 3
- **THEN** a tabela fica com 4 episódios, o episódio 1 e suas cenas não mudam

#### Scenario: Remover episódio com cenas (teste automatizado)
- **WHEN** o cliente salva uma lista sem o episódio 1, que tem cenas
- **THEN** a resposta é 409, e o plano continua como estava

## ADDED Requirements

### Requirement: Conclusão do episódio
`POST /api/projetos/:id/episodios/:n/concluir` SHALL gravar `concluido_em` e enfileirar o job de memória do episódio, respondendo 202 com o job. SHALL dar 409, com mensagem em pt-BR, quando o vídeo final do episódio não existe ou está desatualizado, e quando o episódio anterior não está concluído. `DELETE` na mesma rota SHALL reabrir o episódio (apaga `concluido_em`, mantém a memória) e SHALL dar 409 quando o episódio seguinte já tem cenas.

#### Scenario: Concluir com o vídeo em dia (teste automatizado)
- **WHEN** o episódio 1 tem `video_final_ep1.mp4` mais novo que a mídia das cenas e o cliente conclui
- **THEN** a resposta é 202, a listagem traz o 1 concluído e há um job `memoria_episodio` para ele

#### Scenario: Sem vídeo final (teste automatizado)
- **WHEN** o episódio 1 não tem vídeo final, ou ele está desatualizado
- **THEN** a resposta é 409 pedindo para exportar o vídeo do episódio, e nada muda

#### Scenario: Reabrir com o seguinte gerado (teste automatizado)
- **WHEN** o episódio 2 já tem cenas e o cliente reabre o episódio 1
- **THEN** a resposta é 409, e o episódio 1 continua concluído

### Requirement: Memória do episódio
O job `memoria_episodio` (referência `memoria:<id>:ep_<n>`) SHALL mandar ao modelo o resumo do episódio, as memórias anteriores e as cenas do episódio (falante, fala e descrição) e gravar em `episodios.memoria` o texto devolvido, de até 2.000 caracteres, com o que aconteceu, o estado dos personagens e o que ficou em aberto. `PATCH /api/projetos/:id/episodios/:n` com `{ memoria }` (até 2.000 caracteres) SHALL gravar a memória editada pelo usuário.

#### Scenario: Memória gerada (teste automatizado)
- **WHEN** o episódio 1 é concluído e o Ollama fake devolve a memória
- **THEN** `episodios.memoria` do episódio 1 tem o texto, e o prompt enviado contém as falas do episódio

#### Scenario: Memória editada (teste automatizado)
- **WHEN** o cliente envia uma memória nova para o episódio 1
- **THEN** a listagem traz o texto novo; com 2.001 caracteres a resposta é 400

### Requirement: Replanejar os próximos episódios
`POST /api/projetos/:id/plano/replanejar` com `instrucao` opcional (até 1.000 caracteres) SHALL enfileirar o job `replanejar_plano` (referência `enredo:<id>:replanejar`) e responder 202. O job SHALL mandar ao modelo o enredo, as memórias dos concluídos e o plano restante, e SHALL trocar só os episódios sem cenas pela lista devolvida (1 a 20, com título, resumo e momentos), numerados depois do último com cenas. Com documento, sem aprovação ou com episódio gerado não concluído, SHALL dar 409.

#### Scenario: Novela com mais episódios (teste automatizado)
- **WHEN** num plano de 3 episódios sem documento o 1 está concluído e o Ollama fake devolve 4 episódios novos
- **THEN** o projeto fica com 5 episódios: o 1 igual, com cenas e conclusão, e os episódios 2 a 5 com o plano novo

#### Scenario: Instrução e memória no prompt (teste automatizado)
- **WHEN** o replanejamento é pedido com "a Lia deve ir embora da ilha"
- **THEN** o prompt contém a instrução e a memória do episódio 1

#### Scenario: Projeto com documento (teste automatizado)
- **WHEN** um projeto com documento pede o replanejamento
- **THEN** a resposta é 409, e nenhum job é criado
