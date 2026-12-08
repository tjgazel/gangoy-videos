## ADDED Requirements

### Requirement: Abrir pasta restrita ao workspace
A ponte do Electron SHALL expor `abrir_pasta(caminho)` ao renderer. O processo principal SHALL abrir a pasta no gerenciador de arquivos somente quando o caminho resolvido estiver dentro do workspace configurado; caso contrário SHALL recusar sem abrir nada e devolver erro em pt-BR. Quando o caminho é um arquivo, SHALL abrir a pasta que o contém.

#### Scenario: Caminho dentro do workspace (change 6, teste automatizado)
- **WHEN** a validação recebe `<workspace>/projetos/demo/video_final.mp4`
- **THEN** ela aceita e aponta para `<workspace>/projetos/demo`

#### Scenario: Caminho fora do workspace (change 6, teste automatizado)
- **WHEN** a validação recebe `<workspace>/../segredo`, um caminho em outro disco, um prefixo parecido (`<workspace>2/x`) ou um caminho relativo
- **THEN** ela recusa com mensagem em pt-BR e nada é aberto

#### Scenario: Abrir pelo app (change 6, verificação na tela)
- **WHEN** o usuário clica em "Abrir pasta" na etapa Montagem do app Electron
- **THEN** o Explorer abre na pasta do projeto que contém o `video_final.mp4`
