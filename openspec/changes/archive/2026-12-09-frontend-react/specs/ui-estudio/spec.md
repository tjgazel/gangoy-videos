## MODIFIED Requirements

### Requirement: Kit de interface
Todas as telas do app SHALL usar Tailwind CSS v4, componentes shadcn/ui em `frontend/src/components/ui/` e ícones Lucide. As cores, os raios e as fontes SHALL vir de variáveis CSS num só arquivo de tema, com o escuro como padrão e o claro pela mesma alternância de hoje. O reset de CSS do Tailwind SHALL valer para o app inteiro, e o app SHALL NOT carregar Vue, Vuetify nem Pinia.

#### Scenario: Tela nova sem Vuetify (teste automatizado)
- **WHEN** o teste lê o `package.json` e varre `frontend/src`
- **THEN** não há dependência `vue`, `vuetify`, `pinia`, `vue-router` nem `reka-ui`, nenhum arquivo `.vue` e nenhum elemento renderizado com classe `v-` nas telas montadas pelos testes

#### Scenario: Convivência visual (verificação na tela)
- **WHEN** o usuário navega entre o Início, um canal e as abas Plano e Episódios de uma série, nos temas escuro e claro
- **THEN** todas as telas usam o mesmo kit, sem links sublinhados, margens ou botões fora do tema

## ADDED Requirements

### Requirement: Porte sem mudança de comportamento
A troca do framework do renderer SHALL preservar as rotas (com `#`), os redirecionamentos, os textos, os `data-testid` e as chamadas à API de cada tela. Toda tela portada SHALL ter um teste de componente que cobre os mesmos casos do teste anterior.

#### Scenario: Rotas e redirecionamentos mantidos (teste automatizado)
- **WHEN** o teste navega para `/`, `/jobs`, `/referencias`, `/projetos`, `/canais/<id>/xyz` e `/projetos/<id>/plano`
- **THEN** chega às mesmas telas e redirecionamentos de antes do porte

#### Scenario: Fluxo de série no app portado (verificação na tela)
- **WHEN** o usuário cria um canal, abre a Identidade, cria uma série pelo canal e abre as abas Plano, Episódios, Personagens, Vídeos, Configurações e um episódio
- **THEN** cada tela mostra os mesmos dados e ações de antes, e o job do roteiro aparece na fila
