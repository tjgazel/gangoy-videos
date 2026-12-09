## MODIFIED Requirements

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
