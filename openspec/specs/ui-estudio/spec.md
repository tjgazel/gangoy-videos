# ui-estudio Specification

## Purpose
Kit de interface do estúdio (Tailwind, shadcn-vue e Lucide convivendo com o Vuetify) e as telas Início, Canais e Canal.

## Requirements

### Requirement: Kit de interface
Todas as telas do app SHALL usar Tailwind CSS v4, componentes shadcn/ui em `frontend/src/components/ui/` e ícones Lucide. As cores, os raios e as fontes SHALL vir de variáveis CSS num só arquivo de tema, com o escuro como padrão e o claro pela mesma alternância de hoje. O reset de CSS do Tailwind SHALL valer para o app inteiro, e o app SHALL NOT carregar Vue, Vuetify nem Pinia.

#### Scenario: Tela nova sem Vuetify (teste automatizado)
- **WHEN** o teste lê o `package.json` e varre `frontend/src`
- **THEN** não há dependência `vue`, `vuetify`, `pinia`, `vue-router` nem `reka-ui`, nenhum arquivo `.vue` e nenhum elemento renderizado com classe `v-` nas telas montadas pelos testes

#### Scenario: Convivência visual (verificação na tela)
- **WHEN** o usuário navega entre o Início, um canal e as abas Plano e Episódios de uma série, nos temas escuro e claro
- **THEN** todas as telas usam o mesmo kit, sem links sublinhados, margens ou botões fora do tema

### Requirement: Tela Início
A rota `/inicio` SHALL mostrar os canais (com logo, nome e número de séries), as 6 séries atualizadas mais recentemente (com o canal de cada uma) e os jobs em execução ou na fila. Sem canais, SHALL mostrar um estado vazio com o botão "Criar primeiro canal".

#### Scenario: Início vazio (teste automatizado)
- **WHEN** a lista de canais vem vazia
- **THEN** a tela mostra o estado vazio, e o botão leva à criação de canal

### Requirement: Tela Canais
A rota `/canais` SHALL mostrar os canais em cards (logo ou iniciais na cor principal, nome, idioma, selo "Feito para crianças" quando aplicável e número de séries) e o botão "Novo canal", que abre um diálogo com nome, público, idioma e feito para crianças. Ao criar, SHALL abrir o canal novo.

#### Scenario: Criar canal pela tela (teste automatizado)
- **WHEN** o usuário preenche o diálogo com "Gangoy Kids", marca "Feito para crianças" e confirma
- **THEN** a API de criação recebe os campos, e a rota passa a ser `/canais/<id>`

### Requirement: Tela Canal
A rota `/canais/:id` SHALL mostrar o cabeçalho do canal (logo, nome, idioma e selo infantil) e as abas:
- **Visão geral:** contagem de séries e episódios, e as séries recentes;
- **Séries:** grade de séries do canal e o botão "Nova série";
- **Identidade:** nome, público, idioma, feito para crianças, cores, fonte dos títulos e logo, com prévia;
- **Referências:** as referências vinculadas e a escolha na biblioteca.

A aba fica na URL (`/canais/:id/<aba>`).

#### Scenario: Salvar identidade (teste automatizado)
- **WHEN** o usuário troca a cor principal e a fonte dos títulos na aba Identidade e salva
- **THEN** a API de edição recebe a marca nova, e a prévia do cabeçalho usa a cor e a fonte

#### Scenario: Vincular referência pela aba (teste automatizado)
- **WHEN** o usuário marca uma referência da biblioteca na aba Referências
- **THEN** a API de vínculo recebe a lista com a referência nova, e ela aparece na aba

#### Scenario: Visual de estúdio (verificação na tela)
- **WHEN** o usuário cria dois canais, ajusta a identidade de um deles e navega pelas abas
- **THEN** as telas seguem o tema escuro de estúdio, legíveis e alinhadas, com a marca do canal no cabeçalho

### Requirement: Porte sem mudança de comportamento
A troca do framework do renderer SHALL preservar as rotas (com `#`), os redirecionamentos, os textos, os `data-testid` e as chamadas à API de cada tela. Toda tela portada SHALL ter um teste de componente que cobre os mesmos casos do teste anterior.

#### Scenario: Rotas e redirecionamentos mantidos (teste automatizado)
- **WHEN** o teste navega para `/`, `/jobs`, `/referencias`, `/projetos`, `/canais/<id>/xyz` e `/projetos/<id>/plano`
- **THEN** chega às mesmas telas e redirecionamentos de antes do porte

#### Scenario: Fluxo de série no app portado (verificação na tela)
- **WHEN** o usuário cria um canal, abre a Identidade, cria uma série pelo canal e abre as abas Plano, Episódios, Personagens, Vídeos, Configurações e um episódio
- **THEN** cada tela mostra os mesmos dados e ações de antes, e o job do roteiro aparece na fila
