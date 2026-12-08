# permissoes-ferramentas Specification

## Purpose
Garantir que as ferramentas da pasta do app (ffmpeg, Python embutido) gravem direto no workspace e, quando o Windows impedir por integridade baixa da pasta do app, avisar uma única vez com o comando que o usuário roda como administrador, sem contornos nem elevação pelo app.

## Requirements

### Requirement: Sonda de gravação das ferramentas no workspace
O sistema SHALL verificar, uma vez por workspace (cache de 60 s), se o ffmpeg ou, na falta dele, o Python embutido consegue criar e apagar um arquivo de teste no workspace, com resultado `ok`, `falhou` ou `nao_aplicavel`. Em `falhou`, SHALL trazer mensagem e sugestão em pt-BR com o comando de administrador. O sistema SHALL NOT executar `icacls` nem pedir elevação.

#### Scenario: Ferramenta grava no workspace (teste automatizado)
- **WHEN** a checagem roda com um executor falso que cria o arquivo e sai com código 0
- **THEN** o resultado é `ok` e o arquivo de teste não existe mais

#### Scenario: Ferramenta ausente (teste automatizado)
- **WHEN** nem o ffmpeg nem o Python estão instalados
- **THEN** o resultado é `nao_aplicavel` e nenhum processo é executado

#### Scenario: Sem permissão (teste automatizado)
- **WHEN** o executor falso sai com "Permission denied"
- **THEN** o resultado é `falhou`, a sugestão contém o comando `icacls` com a pasta do app e nenhum `icacls` é executado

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
- **WHEN** o usuário abre o app Electron com o workspace em `D:\GangoyVideosWorkspace`, gera um vídeo Ken Burns, sintetiza uma voz, exporta e clica em "Abrir pasta"
- **THEN** os arquivos são gravados direto no workspace, sem `ferramentas/.saida_tmp`, e o Explorer abre na pasta do projeto

### Requirement: Atualização de ferramentas por versão
O card de ferramenta instalada SHALL esconder "Instalar" e SHALL mostrar "Atualizar para X" só quando a versão disponível for mais nova que a instalada.

#### Scenario: Versão nova disponível (teste automatizado)
- **WHEN** o ffmpeg instalado é 9.0.2 e a fonte informa 9.1.0
- **THEN** o status traz `versao_disponivel = '9.1.0'` e o card mostra "Atualizar para 9.1.0" sem "Instalar"

#### Scenario: Sem rede (teste automatizado)
- **WHEN** a consulta de versão falha
- **THEN** o status não traz `versao_disponivel` e o card não mostra botão de atualizar

### Requirement: Erro de permissão nos jobs
Quando um job de ffmpeg ou Python falhar com "Permission denied" ou `PermissionError`, o sistema SHALL encerrar o job com mensagem e sugestão em pt-BR iguais às da checagem de gravação.

#### Scenario: Ken Burns sem permissão (teste automatizado)
- **WHEN** o ffmpeg falso do job de Ken Burns falha com "Permission denied"
- **THEN** o job termina em `erro` com a sugestão que contém o comando `icacls`
