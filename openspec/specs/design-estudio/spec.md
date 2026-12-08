# design-estudio Specification

## Purpose
Define a identidade visual de estúdio do Gangoy Vídeos: temas, tokens, tipografia local,
componentes base reutilizados pelas telas e regras mínimas de acessibilidade.

## Requirements

### Requirement: Temas de estúdio com tokens do roadmap
A interface SHALL oferecer os temas `estudio_escuro` (padrão) e `estudio_claro`, usando as cores, a grade, o raio e a densidade definidos no roadmap §7. Botões SHALL exibir o texto sem caixa alta forçada.

#### Scenario: Tema escuro aplicado na abertura (teste automatizado)
- **WHEN** o app é montado sem tema salvo
- **THEN** o tema ativo é `estudio_escuro`, com fundo `#0E0F13` e primária `#F5A524`

#### Scenario: Visual de estúdio nas telas (verificação na tela)
- **WHEN** o usuário abre a lista de projetos no tema escuro
- **THEN** vê fundo escuro, botões âmbar sem caixa alta e controles compactos

### Requirement: Tipografia local sem internet
A interface SHALL usar Inter como fonte de texto e JetBrains Mono para seeds e caminhos de arquivo, ambas carregadas de arquivos locais empacotados com o app, sem requisição a CDN.

#### Scenario: Fontes servidas localmente (verificação na tela)
- **WHEN** o app abre com a rede desligada
- **THEN** o texto aparece em Inter, uma seed de cena aparece em JetBrains Mono e a aba de rede não mostra requisição de fonte externa

### Requirement: Cabeçalho de página padronizado
Cada tela SHALL usar um cabeçalho com título, subtítulo opcional e uma área de ações à direita.

#### Scenario: Título e ações (teste automatizado)
- **WHEN** o cabeçalho é montado com título "Voz", subtítulo e um botão no slot de ações
- **THEN** renderiza o título num `h1`, o subtítulo e o botão

### Requirement: Estados de carregamento, vazio e erro padronizados
As telas SHALL mostrar carregamento, vazio e erro com um mesmo componente. O estado de erro SHALL exibir a mensagem, a sugestão quando houver e um botão "Tentar de novo".

#### Scenario: Erro com sugestão e nova tentativa (teste automatizado)
- **WHEN** o componente recebe estado `erro`, mensagem e sugestão, e o usuário clica em "Tentar de novo"
- **THEN** a mensagem e a sugestão aparecem e o evento `tentar` é emitido uma vez

#### Scenario: Vazio e carregando (teste automatizado)
- **WHEN** o componente recebe estado `vazio` com um texto, ou estado `carregando`
- **THEN** mostra o texto do vazio, ou um indicador de progresso com rótulo acessível "Carregando"

### Requirement: Status sempre com texto, ícone e cor
Todo status exibido (de job ou de etapa) SHALL usar um mapa único status → cor, ícone e texto em pt-BR, nunca só a cor.

#### Scenario: Chip de status (teste automatizado)
- **WHEN** o chip recebe o status `erro`
- **THEN** exibe o texto "Erro", o ícone de alerta e a cor `error`

#### Scenario: Status desconhecido (teste automatizado)
- **WHEN** o chip recebe um status fora do mapa
- **THEN** exibe o próprio valor como texto, com cor neutra

### Requirement: Botões só com ícone acessíveis
Todo botão que mostra apenas um ícone SHALL ter `aria-label` em pt-BR descrevendo a ação.

#### Scenario: Rail e topo com rótulos (teste automatizado)
- **WHEN** o shell é montado
- **THEN** cada botão só com ícone do rail, do topo e do dock tem `aria-label` não vazio
