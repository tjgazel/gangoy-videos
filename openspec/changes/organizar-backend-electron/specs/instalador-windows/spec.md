## MODIFIED Requirements

### Requirement: Pasta dados preservada na atualização
Na atualização, o instalador SHALL preservar `<instalação>\dados\` junto com `ferramentas\`, para que o ponteiro do workspace sobreviva. Na desinstalação, SHALL apagar as duas pastas junto com o app. O workspace fica fora da instalação e SHALL continuar intacto.

#### Scenario: Script do instalador (teste automatizado)
- **WHEN** o `electron/instalador/installer.nsh` é lido pelo teste
- **THEN** o ramo de atualização pula `ferramentas` e `dados`, e o de desinstalação apaga `$INSTDIR` inteiro
