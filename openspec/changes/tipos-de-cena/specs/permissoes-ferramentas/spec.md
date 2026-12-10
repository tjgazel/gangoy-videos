## MODIFIED Requirements

### Requirement: Verificação nos pontos de configuração
O sistema SHALL rodar a checagem ao definir ou redefinir o workspace, ao instalar, atualizar ou verificar qualquer ferramenta e ao listar as ferramentas. SHALL mostrar o resultado na tela só quando ele for `falhou`, num alerta único.

#### Scenario: Troca de workspace (teste automatizado)
- **WHEN** `PUT /api/workspace` confirma um local
- **THEN** a resposta traz `gravacao` com o resultado da checagem

#### Scenario: Card da ferramenta (teste automatizado)
- **WHEN** o painel Ferramentas recebe `gravacao.estado = 'falhou'`
- **THEN** aparece um único alerta com a mensagem e a sugestão, e os cards não têm linha de gravação nem botão de administrador

#### Scenario: Sem alerta quando grava (teste automatizado)
- **WHEN** o painel recebe `gravacao.estado = 'ok'`
- **THEN** nenhum alerta ou linha de gravação aparece

#### Scenario: Workspace real no app (verificação na tela)
- **WHEN** o usuário abre o app Electron com o workspace em `D:\GangoyVideosWorkspace`, sintetiza uma voz, exporta um episódio e clica em "Abrir pasta"
- **THEN** os arquivos são gravados direto no workspace, sem `ferramentas/.saida_tmp`, e o Explorer abre na pasta do projeto

## ADDED Requirements

### Requirement: Erro de permissão nos jobs de ferramenta
Quando um job de ffmpeg ou Python falhar com "Permission denied" ou `PermissionError`, o sistema SHALL encerrar o job com mensagem e sugestão em pt-BR iguais às da checagem de gravação.

#### Scenario: ffmpeg sem permissão (teste automatizado)
- **WHEN** o ffmpeg falso da normalização de volume do render falha com "Permission denied"
- **THEN** o job termina em `erro` com a sugestão que contém o comando `icacls`

## REMOVED Requirements

### Requirement: Erro de permissão nos jobs
**Reason**: o cenário de referência usava o job de Ken Burns em ffmpeg, que sai (design D7).
**Migration**: a mesma regra segue em "Erro de permissão nos jobs de ferramenta", com o ffmpeg da normalização de volume.
