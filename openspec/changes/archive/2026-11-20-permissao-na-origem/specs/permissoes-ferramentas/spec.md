## MODIFIED Requirements

### Requirement: Sonda de gravação das ferramentas no workspace
O sistema SHALL verificar uma única vez por workspace (cache de 60 s) se as ferramentas da pasta do app conseguem criar um arquivo no workspace atual. Para isso, SHALL usar o ffmpeg instalado ou, na falta dele, o Python embutido, apagando o arquivo de teste em seguida. O resultado SHALL ser `ok`, `falhou` ou `nao_aplicavel`. Em `falhou`, SHALL trazer mensagem e sugestão em pt-BR com o comando `icacls "<pasta do app>" /setintegritylevel "(OI)(CI)M"` para o usuário rodar como administrador. O sistema SHALL NOT executar `icacls` nem pedir elevação.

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

## ADDED Requirements

### Requirement: Erro de permissão nos jobs
Quando um job de ffmpeg ou Python falhar com "Permission denied" ou `PermissionError`, o sistema SHALL encerrar o job com mensagem e sugestão em pt-BR iguais às da checagem de gravação.

#### Scenario: Ken Burns sem permissão (teste automatizado)
- **WHEN** o ffmpeg falso do job de Ken Burns falha com "Permission denied"
- **THEN** o job termina em `erro` com a sugestão que contém o comando `icacls`

## REMOVED Requirements

### Requirement: Ajuste automático da permissão no Windows
**Reason**: elevar o rótulo exige administrador e o ajuste sem elevação nunca funciona; a causa foi corrigida na origem.
**Migration**: a sugestão da checagem mostra o comando para o usuário rodar como administrador.

### Requirement: Contorno por pasta temporária
**Reason**: o contorno existia só por causa do rótulo baixo na pasta do app; no app instalado a pasta tem integridade média.
**Migration**: os jobs gravam direto no workspace; a escrita atômica do export usa `video_final.tmp.mp4` na pasta do projeto.

### Requirement: Ajuste de permissão com administrador
**Reason**: o app não deve mexer em rótulos de segurança nem pedir elevação para isso.
**Migration**: o usuário roda o comando da sugestão; a rota `POST /api/ferramentas/permissoes/ajustar` sai.
