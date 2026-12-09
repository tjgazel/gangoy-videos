## MODIFIED Requirements

### Requirement: Shell do aplicativo com tema persistente
O app SHALL abrir como shell Electron com o kit de interface do estúdio e SHALL persistir a escolha de tema claro/escuro entre sessões. O tema padrão, sem escolha salva, SHALL ser o escuro, e a alternância SHALL ficar na barra lateral de navegação.

#### Scenario: Tema persiste entre sessões (C-1, verificação na tela)
- **WHEN** o app é aberto com `dev` e o usuário troca o tema claro/escuro pelo botão da barra lateral
- **THEN** o app exibe o kit do estúdio e o tema escolhido é mantido ao reabrir

#### Scenario: Padrão escuro (teste automatizado)
- **WHEN** `GET /api/tema` é chamado sem tema salvo
- **THEN** a resposta é `{ tema: 'escuro' }`

## REMOVED Requirements

### Requirement: Shell e telas sem classes do Vuetify 2
**Reason**: O Vuetify sai do app; a regra sobre classes do Vuetify 2 deixa de ter objeto.
**Migration**: A ausência do Vuetify passa a ser verificada pelo requisito "Kit de interface" de `ui-estudio`.
