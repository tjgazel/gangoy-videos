# Spec Delta

## MODIFIED Requirements

### Requirement: Shell do aplicativo com tema persistente
O app SHALL abrir como shell Electron com Vue 3 + Vuetify 3 e SHALL persistir a escolha de tema claro/escuro entre sessões. O tema padrão, sem escolha salva, SHALL ser o escuro, e a alternância SHALL ficar no rail de navegação.

#### Scenario: Tema persiste entre sessões (C-1, verificação na tela)
- **WHEN** o app é aberto com `dev` e o usuário troca o tema claro/escuro pelo botão do rail
- **THEN** o app exibe Vue + Vuetify e o tema escolhido é mantido ao reabrir

#### Scenario: Padrão escuro (teste automatizado)
- **WHEN** `GET /api/tema` é chamado sem tema salvo
- **THEN** a resposta é `{ tema: 'escuro' }`

## ADDED Requirements

### Requirement: Rail de navegação
O shell SHALL ter um rail lateral de 64 px com os destinos Projetos e Sistema, marcando o destino ativo, e o botão de alternar tema no rodapé do rail.

#### Scenario: Destinos do rail (teste automatizado)
- **WHEN** o shell é montado na rota `/projetos`
- **THEN** o rail mostra os itens Projetos e Sistema, com Projetos ativo

#### Scenario: Rota raiz (teste automatizado)
- **WHEN** o usuário acessa `/`
- **THEN** é redirecionado para `/projetos`

### Requirement: Topo com breadcrumb e chip de GPU
O shell SHALL ter uma barra superior de 48 px com o breadcrumb da rota atual e um chip com o nome da GPU e a VRAM livre/total vindos do store de recursos. Sem dados de GPU, o chip SHALL dizer "GPU indisponível".

#### Scenario: Breadcrumb de etapa (teste automatizado)
- **WHEN** a rota é `/projetos/:id/voz` de um projeto com título "Lenda"
- **THEN** o breadcrumb mostra "Projetos › Lenda › Voz"

#### Scenario: Chip de GPU (teste automatizado)
- **WHEN** o store de recursos tem uma GPU "RTX 4070" com 9,5 de 12 GB livres
- **THEN** o chip mostra "RTX 4070" e "9,5/12 GB"

### Requirement: Dock de jobs no rodapé
O shell SHALL ter um dock de jobs no rodapé, integrado ao layout (sem sobrepor o conteúdo), que mostra o job ativo com um rótulo amigável em pt-BR e o resumo da fila, e abre o painel da fila.

#### Scenario: Job ativo com rótulo amigável (teste automatizado)
- **WHEN** o store da fila tem um job `sintetizar_voz` executando
- **THEN** o dock mostra "Sintetizando voz" e o status "Executando"

#### Scenario: Dock não cobre o conteúdo (verificação na tela)
- **WHEN** o usuário rola até o fim de uma lista longa de cenas
- **THEN** a última cena fica visível acima do dock
