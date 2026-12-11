## MODIFIED Requirements

### Requirement: Rail de navegação
O shell SHALL ter uma barra lateral feita com o kit de interface novo, com os destinos Início (`/inicio`), Canais (`/canais`), Descobrir (`/descobrir`), Formatos (`/formatos`), Fila e GPU (`/fila`), Modelos (`/modelos`) e Sistema (`/sistema`), marcando o destino ativo (inclusive nas rotas filhas, como `/canais/:id` e as telas da série, que marcam Canais). O rodapé da barra SHALL ter Configurações e o botão de alternar o tema. A troca da pasta de trabalho (workspace) SHALL ficar na página Configurações, e não na tela Sistema. A rota `/projetos` deixa de existir como lista.

#### Scenario: Destinos do rail (teste automatizado)
- **WHEN** o shell é montado na rota `/canais`
- **THEN** a barra mostra Início, Canais, Descobrir, Formatos, Fila e GPU, Modelos e Sistema, com Canais ativo, e Configurações e o tema no rodapé

#### Scenario: Formatos ativo (teste automatizado)
- **WHEN** o shell é montado em `/formatos`
- **THEN** o item Formatos aparece ativo, logo depois de Descobrir

#### Scenario: Rota raiz (teste automatizado)
- **WHEN** o usuário acessa `/`
- **THEN** é redirecionado para `/inicio`

#### Scenario: Série marca Canais (teste automatizado)
- **WHEN** o shell é montado em `/projetos/<id>/plano`
- **THEN** o item Canais aparece ativo

#### Scenario: Workspace na página Configurações (teste automatizado)
- **WHEN** as telas Sistema e Configurações são montadas
- **THEN** a seção de pasta de trabalho aparece em Configurações e não em Sistema
