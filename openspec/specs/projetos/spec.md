# projetos Specification

## Purpose
CRUD de projetos de vídeo (título, modelo Ollama, resolução, duração e número de cenas).

## Requirements

### Requirement: CRUD de projetos
A API SHALL permitir criar, listar, ler, atualizar e excluir projetos. O contrato de projeto SHALL incluir `modo_voz` (`"narrado"` | `"personagens"`, default `"narrado"`) e `voz_narrador` (string, default: voz pt-BR do motor). O projeto SHALL NOT ter modelo do Ollama: a criação ou atualização com o campo `modelo` SHALL ser rejeitada citando o campo, e as respostas SHALL NOT trazê-lo. A listagem SHALL vir ordenada por `criado_em` decrescente, e um projeto inexistente SHALL responder 404 com mensagem em pt-BR.

#### Scenario: Ciclo completo do projeto (F1 C-1, teste automatizado)
- **WHEN** um projeto é criado com título válido, lido por `GET /api/projetos/:id`, atualizado por `PUT` e excluído por `DELETE`
- **THEN** aparece na listagem ordenada por `criado_em` desc, os campos são devolvidos, a atualização é refletida e a exclusão o remove

#### Scenario: Modo de voz por projeto (F3, teste automatizado)
- **WHEN** um projeto é atualizado com `modo_voz: "personagens"` e `voz_narrador: "pm_alex"`
- **THEN** a `GET /api/projetos/:id` devolve os dois valores; `modo_voz` inválido é rejeitado citando o campo

#### Scenario: Projeto inexistente (F1 C-1, teste automatizado)
- **WHEN** `GET /api/projetos/nonexistente` é chamado
- **THEN** a resposta é 404 com mensagem em pt-BR

#### Scenario: Campo modelo rejeitado (teste automatizado)
- **WHEN** um projeto é criado com `modelo: "qualquer"` no corpo
- **THEN** a resposta é 400 citando o campo `modelo`, e a leitura de um projeto existente não traz `modelo`

### Requirement: Alias do projeto
O sistema SHALL gerar automaticamente um alias a partir do título do projeto em
criação: minúsculo, sem acento, espaços substituídos por hífens. O alias SHALL
ser devolvido em todas as respostas da API de projetos e SHALL ser único por
workspace — em caso de colisão, o sufixo `-2`, `-3`… é acrescentado. O alias
servirá como nome da pasta `projetos/<alias>/` no workspace.

#### Scenario: Alias gerado pelo título (F2, teste automatizado)
- **WHEN** um projeto é criado com o título "Minha Série Aventura"
- **THEN** a resposta inclui `alias: "minha-serie-aventura"`

#### Scenario: Colisão de alias (F2, teste automatizado)
- **WHEN** um segundo projeto é criado com o mesmo título "Minha Série Aventura"
- **THEN** o segundo recebe `alias: "minha-serie-aventura-2"`

### Requirement: Documento fora do PUT
O PUT SHALL NOT aceitar nem alterar `documento_historia`, `documento_nome` nem o intervalo de páginas: o documento só muda pela rota própria. A leitura do projeto SHALL trazer `documento_nome`, `documento_caracteres` (do recorte), `documento_paginas_total`, `documento_pagina_inicio` e `documento_pagina_fim`, mas não o texto. Sem documento, esses campos SHALL vir nulos.

#### Scenario: PUT preserva o documento (teste automatizado)
- **WHEN** um projeto com documento recebe um PUT completo vindo da etapa Render
- **THEN** `documento_nome`, o texto e o intervalo de páginas continuam iguais

#### Scenario: Leitura com páginas (teste automatizado)
- **WHEN** um projeto recebe um PDF de 5 páginas com o intervalo 2 a 4 e é lido por `GET /api/projetos/:id`
- **THEN** a resposta traz `documento_paginas_total` 5, `documento_pagina_inicio` 2, `documento_pagina_fim` 4 e não traz o texto

### Requirement: Série ligada a um canal
O projeto (apresentado como "Série" na interface) SHALL ter `canal_id`, obrigatório na criação. Criar sem `canal_id` SHALL dar 400, e com um canal inexistente SHALL dar 404. O PUT SHALL NOT trocar o canal. `GET /api/projetos?canal=<id>` SHALL listar só as séries do canal, e a leitura do projeto SHALL trazer `canal_id` e `canal_nome`.

#### Scenario: Criar série no canal (teste automatizado)
- **WHEN** um projeto é criado com o `canal_id` de um canal existente e outro sem `canal_id`
- **THEN** o primeiro volta com `canal_id` e `canal_nome`, e o segundo recebe 400

#### Scenario: Listar por canal (teste automatizado)
- **WHEN** há 2 séries no canal A e 1 no canal B, e a listagem é pedida com `?canal=A`
- **THEN** a resposta traz só as 2 séries do canal A

### Requirement: Modo do documento
O projeto SHALL ter `modo_documento` (`"integral"` | `"resumo"` | `"inspiracao"`) e `nivel_resumo` (`"essencial"` | `"equilibrado"` | `"detalhado"`), aceitos na criação e no PUT. Na criação, o padrão de `modo_documento` SHALL ser `"resumo"` e o de `nivel_resumo` SHALL ser `"equilibrado"`. Um PUT sem o campo SHALL manter o valor atual, e um valor fora da lista SHALL dar 400 citando o campo.

#### Scenario: Padrões na criação (teste automatizado)
- **WHEN** um projeto é criado sem `modo_documento` nem `nivel_resumo`
- **THEN** ele nasce com `modo_documento` `"resumo"` e `nivel_resumo` `"equilibrado"`, e um PUT seguinte sem os campos mantém esses valores

#### Scenario: Valor inválido (teste automatizado)
- **WHEN** um PUT manda `modo_documento: "livre"` ou `nivel_resumo: "medio"`
- **THEN** a resposta é 400 no formato de erro padrão, citando o campo

#### Scenario: Escolha do modo na tela (verificação na tela)
- **WHEN** o usuário envia um PDF no wizard do projeto novo
- **THEN** o modo aparece com as opções Integral, Resumo fiel e Inspiração, com Resumo fiel marcado, e o nível de resumo aparece só com o Resumo fiel

### Requirement: Modo de vídeo do projeto
O contrato de projeto SHALL incluir `modo_video` (`"ken_burns"` | `"movimento"`, default
`"ken_burns"`), `modelo_movimento` (só `"wan"`, default `"wan"`) e `fallback_ken_burns`
(booleano, default `true`). Valor fora
da lista SHALL ser rejeitado citando o campo.

#### Scenario: Default e persistência (teste automatizado)
- **WHEN** um projeto é criado sem os campos e depois atualizado com `modo_video: "movimento"`
  e `fallback_ken_burns: false`
- **THEN** a primeira leitura devolve `"ken_burns"`, `"wan"` e `true`, e a segunda devolve os
  valores atualizados

#### Scenario: Valor inválido (teste automatizado)
- **WHEN** um projeto é atualizado com `modo_video: "slideshow"` ou `modelo_movimento: "ltx"`
- **THEN** a resposta é 400 citando o campo inválido

### Requirement: Série criada com cópia do formato
Criar um projeto SHALL exigir `formato_id` (um pronto ou um formato da biblioteca). O servidor SHALL copiar os `dados` e as `origem_campos` do formato para `formato` do projeto e gravar o id em `formato_origem_id`. Criar sem `formato_id` SHALL dar 400, e com um formato inexistente, 404. A leitura do projeto SHALL trazer `formato` e `formato_origem_id`.

#### Scenario: Criar com formato (teste automatizado)
- **WHEN** um projeto é criado com `formato_id` `pronto:documental` e outro sem `formato_id`
- **THEN** o primeiro volta com `formato.dados.falas` `so_narrador`, `formato.dados.forma.duracao_min` 8 e `formato_origem_id` `pronto:documental`, e o segundo recebe 400

#### Scenario: Formato inexistente (teste automatizado)
- **WHEN** um projeto é criado com `formato_id` de um formato que não existe
- **THEN** a resposta é 404 com mensagem em pt-BR, e nenhum projeto é criado

### Requirement: Formato da série editado ou recarregado
O PUT do projeto SHALL aceitar `formato` (dados completos, validados pela regra do conteúdo do formato, com a origem dos campos alterados virando `voce`) ou `recarregar_formato_id`, que copia de novo um formato e troca `formato_origem_id`. Os dois juntos ou dados inválidos SHALL dar 400. Um PUT sem os dois SHALL manter o formato atual.

#### Scenario: Editar a cópia (teste automatizado)
- **WHEN** um PUT manda o formato da série com `forma.ppm` 170
- **THEN** a série passa a ter ppm 170 com origem `voce`, e o formato da biblioteca de origem não muda

#### Scenario: Recarregar de outro formato (teste automatizado)
- **WHEN** um PUT manda `recarregar_formato_id` `pronto:lista` numa série criada com Ficção
- **THEN** a série passa a ter os dados de Lista e `formato_origem_id` `pronto:lista`; um PUT seguinte sem campo de formato mantém esses dados

#### Scenario: Formato inválido no PUT (teste automatizado)
- **WHEN** um PUT manda `formato` com `forma.duracao_min` 11, ou `formato` junto com `recarregar_formato_id`
- **THEN** a resposta é 400 no formato de erro padrão, e o formato da série não muda

### Requirement: Total de cenas sem teto
`num_cenas` SHALL aceitar qualquer total maior ou igual a 0, sem o teto antigo de 30.

#### Scenario: Mais de 30 cenas (teste automatizado)
- **WHEN** um projeto recebe 45 cenas
- **THEN** `num_cenas` vale 45, sem erro

### Requirement: Jobs da série parados antes da exclusão
`DELETE /api/projetos/:id` SHALL cancelar os jobs `pendente` e `executando` da série e esperar até 10 s que os em execução cheguem a um estado final antes de apagar qualquer coisa. Se algum continuar em execução, a resposta SHALL ser 409 em pt-BR e nada SHALL ser apagado. A resposta de sucesso SHALL trazer `jobs_cancelados`.

#### Scenario: Jobs da série cancelados antes (teste automatizado)
- **WHEN** a série tem um job pendente e um em execução que obedece ao cancelamento, e recebe `DELETE`
- **THEN** os dois jobs terminam `interrompido` antes de a série sair do banco, e a resposta traz `jobs_cancelados: 2`

#### Scenario: Job que não para (teste automatizado)
- **WHEN** a série tem um job em execução que não termina em 10 s
- **THEN** a resposta é 409, e a série, a pasta e as vozes continuam

### Requirement: Vozes ficam e áudios saem na exclusão
A exclusão SHALL apagar a série com o que depende dela no banco e a pasta `projetos/<alias>`, levando os áudios gerados na série (falas e narração das cenas). A exclusão SHALL NOT apagar nenhuma voz de `vozes_locais`, nem as criadas para a série: essas SHALL ficar com `projeto_id` nulo e o arquivo de referência, se houver, no lugar. A resposta SHALL trazer `vozes_sem_dono` com os nomes delas.

#### Scenario: Voz da série fica sem dono (teste automatizado)
- **WHEN** a série tem uma voz própria usada pelo narrador e cenas com áudio gerado, e recebe `DELETE`
- **THEN** a voz continua em `vozes_locais` com `projeto_id` nulo, a pasta da série com os áudios não existe mais, e a resposta traz o nome da voz em `vozes_sem_dono`

#### Scenario: Outras vozes intactas (teste automatizado)
- **WHEN** uma série que usa uma voz padrão e uma voz do usuário é apagada
- **THEN** as duas vozes continuam iguais

### Requirement: Resumo do que a exclusão apaga
`GET /api/projetos/:id/exclusao` SHALL devolver, sem mudar nada, `titulo`, `canal_id`, `episodios` (quantidade), `audios` (quantidade de cenas com áudio gerado), `vozes_sem_dono` (nomes das vozes da série, que ficam sem dono) e `jobs_ativos` (quantidade). Série inexistente SHALL dar 404.

#### Scenario: Resumo antes de apagar (teste automatizado)
- **WHEN** a série tem 3 episódios, 2 cenas com áudio, 1 voz própria e 1 job pendente
- **THEN** o resumo traz `episodios: 3`, `audios: 2`, `vozes_sem_dono` com o nome da voz e `jobs_ativos: 1`, e o job segue pendente e a voz segue da série
