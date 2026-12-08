## ADDED Requirements

### Requirement: Shell do aplicativo com tema persistente
O app SHALL abrir como shell Electron com Vue 3 + Vuetify 3 e SHALL persistir a escolha de tema claro/escuro entre sessões.

#### Scenario: Tema persiste entre sessões (C-1, verificação na tela)
- **WHEN** o app é aberto com `dev` e o usuário troca o tema claro/escuro no dashboard
- **THEN** o app exibe Vue + Vuetify e o tema escolhido é mantido ao reabrir

### Requirement: Seleção do workspace no primeiro uso
No primeiro uso o app SHALL pedir o local do workspace `GangoyVideosWorkspace`, com pré-seleção da raiz em dev.

#### Scenario: Diálogo na inicialização (C-2, teste automatizado e verificação na tela)
- **WHEN** o app inicia sem workspace configurado
- **THEN** um diálogo pede o local do workspace, já pré-selecionado com a raiz em dev
