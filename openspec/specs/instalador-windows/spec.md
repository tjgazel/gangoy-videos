# instalador-windows Specification

## Purpose
Distribuir o app como instalador Windows por usuário, com as ferramentas dentro da pasta de instalação e o workspace fora dela.

## Requirements

### Requirement: Instalação por usuário sem administrador
O instalador SHALL instalar o app para o usuário atual em `%LOCALAPPDATA%\Programs\<app>`, sem pedir elevação, e SHALL levar junto as migrations do banco e o script de TTS em `ferramentas\tts\`.

#### Scenario: Gerar o instalador (teste automatizado)
- **WHEN** o comando de distribuição roda
- **THEN** um instalador `.exe` é gerado e a configuração tem `perMachine: false`

#### Scenario: Instalar sem UAC (verificação na tela)
- **WHEN** o usuário executa o instalador
- **THEN** não aparece pedido de administrador e o app fica em `%LOCALAPPDATA%\Programs\<app>`

### Requirement: Ferramentas na pasta de instalação
No app instalado, as ferramentas (Python, ffmpeg, ComfyUI e os pacotes e o modelo do VoxCPM2) SHALL ser instaladas e procuradas em `<instalação>\ferramentas\`, e o workspace padrão SHALL ficar fora da pasta de instalação (em `Documentos\GangoyVideosWorkspace`). Uma atualização do app SHALL preservar `ferramentas\`; a desinstalação SHALL remover `ferramentas\` e SHALL NOT tocar no workspace.

#### Scenario: Ferramenta instalada no lugar certo (verificação na tela)
- **WHEN** no app instalado o usuário instala o ffmpeg pelo painel Ferramentas
- **THEN** o binário aparece em `<instalação>\ferramentas\ffmpeg\` e o painel o mostra como ok

#### Scenario: Atualização mantém ferramentas (verificação na tela)
- **WHEN** o usuário instala uma versão nova por cima da atual
- **THEN** `<instalação>\ferramentas\` continua com o mesmo conteúdo e o painel não pede reinstalação

#### Scenario: Desinstalação preserva o workspace (verificação na tela)
- **WHEN** o usuário desinstala o app
- **THEN** a pasta de instalação some e o workspace com projetos e banco continua intacto

### Requirement: Pasta dados preservada na atualização
Na atualização, o instalador SHALL preservar `<instalação>\dados\` junto com `ferramentas\`, para que o ponteiro do workspace sobreviva. Na desinstalação, SHALL apagar as duas pastas junto com o app. O workspace fica fora da instalação e SHALL continuar intacto.

#### Scenario: Script do instalador (teste automatizado)
- **WHEN** o `electron/instalador/installer.nsh` é lido pelo teste
- **THEN** o ramo de atualização pula `ferramentas` e `dados`, e o de desinstalação apaga `$INSTDIR` inteiro
