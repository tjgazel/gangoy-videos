# canais Specification

## Purpose
Cadastro dos canais do YouTube (um por público), com marca, séries ligadas a cada canal e referências que inspiram o formato.

## Requirements

### Requirement: Cadastro do canal
A API SHALL permitir criar, listar, ler, editar e excluir canais em `/api/canais`. O canal SHALL ter `id`, `nome` (1 a 80 caracteres, único sem diferença de maiúsculas e acentos), `publico` (texto livre de até 200 caracteres), `feito_para_criancas` (booleano, padrão `false`), `idioma` (`"pt"` ou `"en"`, padrão `"pt"`), `marca` e as datas de criação e atualização. Um valor inválido SHALL dar 400 citando o campo, e um nome repetido SHALL dar 409.

#### Scenario: Criar e listar (teste automatizado)
- **WHEN** o canal "Gangoy Bíblia" é criado só com o nome
- **THEN** ele volta com `idioma` "pt", `feito_para_criancas` false e a marca padrão, e aparece em `GET /api/canais`

#### Scenario: Nome repetido e campo inválido (teste automatizado)
- **WHEN** outro canal é criado com o nome "gangoy biblia", ou um canal recebe `idioma: "es"`
- **THEN** a primeira resposta é 409, e a segunda é 400 citando `idioma`

### Requirement: Marca do canal
A `marca` SHALL ter `cor_principal` e `cor_destaque` (hex `#RRGGBB`), `fonte_titulos` (uma das fontes locais oferecidas pelo app) e `logo` (caminho do arquivo ou `null`). `PUT /api/canais/:id/logo` SHALL aceitar PNG, JPEG ou WebP de até 2 MB, gravar o arquivo em `canais/<id>/` no workspace e trocar o logo anterior. `GET /api/canais/:id/logo` SHALL servir a imagem.

#### Scenario: Cores e logo (teste automatizado)
- **WHEN** a marca recebe `cor_principal: "#C0392B"` e um PNG de 50 KB é enviado como logo
- **THEN** o canal volta com a cor e o caminho do logo, e o GET do logo devolve a imagem

#### Scenario: Logo recusado (teste automatizado)
- **WHEN** um GIF ou um PNG de 3 MB é enviado
- **THEN** a resposta é 400, e o logo anterior continua

### Requirement: Séries do canal
`GET /api/canais/:id/series` SHALL listar as séries (projetos) do canal, da mais recente para a mais antiga. A listagem de canais SHALL trazer o número de séries de cada um. Excluir um canal que ainda tem séries SHALL dar 409, com a sugestão de excluir ou mover as séries antes.

#### Scenario: Excluir canal com série (teste automatizado)
- **WHEN** um canal com 1 série recebe `DELETE`
- **THEN** a resposta é 409, e o canal e a série continuam

### Requirement: Referências do canal
`PUT /api/canais/:id/referencias` SHALL receber `{ ids }` com as referências estudadas que inspiram o canal e SHALL substituir o vínculo anterior. A leitura do canal SHALL trazer as referências vinculadas (id, nome, idioma e estado). Uma referência pode estar ligada a vários canais. Excluir a referência ou o canal SHALL apagar o vínculo.

#### Scenario: Vincular referências (teste automatizado)
- **WHEN** duas referências são vinculadas ao canal e depois uma delas é excluída
- **THEN** a leitura do canal traz primeiro as duas e, depois da exclusão, só a restante

### Requirement: Recomeço do banco
A migration 041 SHALL apagar todos os projetos e o que depende deles (episódios, cenas, personagens e fichas), mantendo as referências, as vozes e as configurações. Os arquivos de mídia dos projetos apagados não precisam ser removidos do disco.

#### Scenario: Projetos de teste apagados (teste automatizado)
- **WHEN** a migration roda num banco com 2 projetos, 1 referência e 1 voz salva
- **THEN** sobram 0 projetos, 0 episódios e 0 cenas, e a referência e a voz continuam
