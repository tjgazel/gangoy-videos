## ADDED Requirements

### Requirement: Sonda de gravação das ferramentas no workspace
O sistema SHALL verificar se cada ferramenta executável instalada (ffmpeg e Python embutido) consegue criar um arquivo no workspace atual, apagando o arquivo de teste em seguida, e SHALL classificar o resultado como `ok`, `ajustada`, `falhou` ou `nao_aplicavel`.

#### Scenario: Ferramenta grava no workspace (teste automatizado)
- **WHEN** a sonda roda com um executor falso que cria o arquivo e sai com código 0
- **THEN** o resultado da ferramenta é `ok` e o arquivo de teste não existe mais

#### Scenario: Ferramenta ausente (teste automatizado)
- **WHEN** o binário da ferramenta não está instalado
- **THEN** o resultado é `nao_aplicavel` e nenhum processo é executado

### Requirement: Ajuste automático da permissão no Windows
Quando a sonda falhar por permissão no Windows, o sistema SHALL aplicar integridade Média em `ferramentas/` e repetir a sonda, devolvendo `ajustada` se passar e `falhou` com o comando manual na sugestão se continuar falhando.

#### Scenario: Falha de permissão corrigida (teste automatizado)
- **WHEN** a primeira sonda sai com "Permission denied" e a segunda passa
- **THEN** o `icacls` com `/setintegritylevel (OI)(CI)M /T /C` foi chamado uma vez sobre `ferramentas/` e o resultado é `ajustada`

#### Scenario: Ajuste sem efeito (teste automatizado)
- **WHEN** a sonda continua falhando depois do ajuste
- **THEN** o resultado é `falhou` e a sugestão contém o comando `icacls` para o usuário rodar

#### Scenario: Fora do Windows (teste automatizado)
- **WHEN** a sonda falha por permissão em outra plataforma
- **THEN** nenhum `icacls` é chamado e o resultado é `falhou`

### Requirement: Verificação nos pontos de configuração
O sistema SHALL rodar a verificação ao definir ou redefinir o workspace, ao instalar ou verificar qualquer ferramenta e ao listar as ferramentas, e SHALL mostrar o resultado na tela.

#### Scenario: Troca de workspace (teste automatizado)
- **WHEN** `PUT /api/workspace` confirma um local
- **THEN** a resposta traz `permissoes` com o resultado de cada ferramenta

#### Scenario: Card da ferramenta (teste automatizado)
- **WHEN** o painel Ferramentas recebe um status com `gravacao.estado = 'falhou'`
- **THEN** o card mostra "Gravação no workspace" com a mensagem e a sugestão

#### Scenario: Workspace real no app (verificação na tela)
- **WHEN** o usuário abre Sistema › Ferramentas com o workspace em `D:\GangoyVideosWorkspace`
- **THEN** ffmpeg e Python mostram "Gravação no workspace: ok" ou "ajustada", e gerar um vídeo Ken Burns grava `video.mp4` no workspace real

### Requirement: Contorno por pasta temporária
O sistema SHALL gravar as saídas de ffmpeg e Python numa pasta temporária dentro de `ferramentas/` e mover o resultado para o workspace pelo processo do app, apagando a pasta temporária também em erro ou cancelamento.

#### Scenario: Saída movida para o destino (teste automatizado)
- **WHEN** `com_saida_temporaria(destino, fn)` roda e `fn` grava o arquivo no caminho temporário
- **THEN** o arquivo existe em `destino` e a pasta temporária não existe mais

#### Scenario: Falha não deixa lixo (teste automatizado)
- **WHEN** `fn` lança ou o sinal é abortado
- **THEN** a pasta temporária é apagada e `destino` não é criado

### Requirement: Ajuste de permissão com administrador
O sistema SHALL oferecer, no Windows, o ajuste elevado da integridade de `ferramentas/` pelo UAC, refazendo a sonda depois.

#### Scenario: Ajuste aprovado (teste automatizado)
- **WHEN** `POST /api/ferramentas/permissoes/ajustar` roda com o elevador falso aprovando
- **THEN** o elevador recebe os argumentos do `icacls` e a resposta traz a sonda refeita

#### Scenario: UAC recusado (teste automatizado)
- **WHEN** o elevador falso indica recusa
- **THEN** a resposta é 409 com mensagem em pt-BR

### Requirement: Atualização de ferramentas por versão
O card de ferramenta instalada SHALL esconder "Instalar" e SHALL mostrar "Atualizar para X" só quando a versão disponível for mais nova que a instalada.

#### Scenario: Versão nova disponível (teste automatizado)
- **WHEN** o ffmpeg instalado é 9.0.2 e a fonte informa 9.1.0
- **THEN** o status traz `versao_disponivel = '9.1.0'` e o card mostra "Atualizar para 9.1.0" sem "Instalar"

#### Scenario: Sem rede (teste automatizado)
- **WHEN** a consulta de versão falha
- **THEN** o status não traz `versao_disponivel` e o card não mostra botão de atualizar
