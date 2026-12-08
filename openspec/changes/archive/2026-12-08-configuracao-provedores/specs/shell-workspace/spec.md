## MODIFIED Requirements

### Requirement: Rail de navegação
O shell SHALL ter um rail lateral de 64 px com os destinos Projetos, Sistema, Jobs e Configurações, marcando o destino ativo, e o botão de alternar tema no rodapé do rail. A troca da pasta de trabalho (workspace) SHALL ficar na página Configurações, e não mais na tela Sistema.

#### Scenario: Destinos do rail (teste automatizado)
- **WHEN** o shell é montado na rota `/projetos`
- **THEN** o rail mostra os itens Projetos, Sistema, Jobs e Configurações, com Projetos ativo

#### Scenario: Rota raiz (teste automatizado)
- **WHEN** o usuário acessa `/`
- **THEN** é redirecionado para `/projetos`

#### Scenario: Workspace na página Configurações (teste automatizado)
- **WHEN** as telas Sistema e Configurações são montadas
- **THEN** a seção de pasta de trabalho aparece em Configurações e não em Sistema
