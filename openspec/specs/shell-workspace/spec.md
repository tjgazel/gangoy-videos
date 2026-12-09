# shell-workspace Specification

## Purpose
Shell Electron + Vue + Vuetify do Gangoy Vídeos, com tema persistente e escolha do workspace no primeiro uso.

## Requirements

### Requirement: Shell do aplicativo com tema persistente
O app SHALL abrir como shell Electron com Vue 3 + Vuetify 3 e SHALL persistir a escolha de tema claro/escuro entre sessões. O tema padrão, sem escolha salva, SHALL ser o escuro, e a alternância SHALL ficar no rail de navegação.

#### Scenario: Tema persiste entre sessões (C-1, verificação na tela)
- **WHEN** o app é aberto com `dev` e o usuário troca o tema claro/escuro pelo botão do rail
- **THEN** o app exibe Vue + Vuetify e o tema escolhido é mantido ao reabrir

#### Scenario: Padrão escuro (teste automatizado)
- **WHEN** `GET /api/tema` é chamado sem tema salvo
- **THEN** a resposta é `{ tema: 'escuro' }`

### Requirement: Seleção do workspace no primeiro uso
No primeiro uso o app SHALL pedir o local do workspace `GangoyVideosWorkspace`, com pré-seleção da raiz em dev.

#### Scenario: Diálogo na inicialização (C-2, teste automatizado e verificação na tela)
- **WHEN** o app inicia sem workspace configurado
- **THEN** um diálogo pede o local do workspace, já pré-selecionado com a raiz em dev

### Requirement: Console de debug só em desenvolvimento
O console de debug SHALL aparecer somente quando o app roda em modo de desenvolvimento, e seu botão de limpar SHALL exibir um ícone válido.

#### Scenario: Build de produção sem console (teste automatizado)
- **WHEN** o shell monta com `import.meta.env.DEV` falso
- **THEN** o console de debug não é renderizado

#### Scenario: Dev com console e ícone (teste automatizado)
- **WHEN** o shell monta em desenvolvimento e há logs
- **THEN** o console aparece e o botão de limpar renderiza um ícone SVG, não o texto `mdiAccount`

### Requirement: Shell e telas sem classes do Vuetify 2
Shell, barra global e telas SHALL usar apenas classes utilitárias do Vuetify 3 (por exemplo `text-body-2`, `text-white`, `flex-grow-1`), sem as do Vuetify 2 (`body-2`, `white--text`, `grow`).

#### Scenario: Nenhuma classe do Vuetify 2 (teste automatizado)
- **WHEN** o teste varre os `.vue` de `frontend/src` procurando `body-2` sem prefixo `text-`, `white--text`, a classe `grow`, `text-title-medium` e `color="medium"`
- **THEN** nenhuma ocorrência é encontrada

#### Scenario: Barra global montada sem erro (teste automatizado)
- **WHEN** a barra global monta com a fila simulada vazia e com um job
- **THEN** o texto renderizado não contém atributos vazados e o console não registra erro

### Requirement: Rail de navegação
O shell SHALL ter uma barra lateral feita com o kit de interface novo, com os destinos Início (`/inicio`), Canais (`/canais`), Descobrir (`/descobrir`), Fila e GPU (`/fila`), Modelos (`/modelos`) e Sistema (`/sistema`), marcando o destino ativo (inclusive nas rotas filhas, como `/canais/:id` e as telas da série, que marcam Canais). O rodapé da barra SHALL ter Configurações e o botão de alternar o tema. A troca da pasta de trabalho (workspace) SHALL ficar na página Configurações, e não na tela Sistema. A rota `/projetos` deixa de existir como lista.

#### Scenario: Destinos do rail (teste automatizado)
- **WHEN** o shell é montado na rota `/canais`
- **THEN** a barra mostra Início, Canais, Descobrir, Fila e GPU, Modelos e Sistema, com Canais ativo, e Configurações e o tema no rodapé

#### Scenario: Rota raiz (teste automatizado)
- **WHEN** o usuário acessa `/`
- **THEN** é redirecionado para `/inicio`

#### Scenario: Série marca Canais (teste automatizado)
- **WHEN** o shell é montado em `/projetos/<id>/plano`
- **THEN** o item Canais aparece ativo

#### Scenario: Workspace na página Configurações (teste automatizado)
- **WHEN** as telas Sistema e Configurações são montadas
- **THEN** a seção de pasta de trabalho aparece em Configurações e não em Sistema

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

### Requirement: Ponteiro do workspace na instalação
O app SHALL guardar o caminho absoluto do workspace atual em `<dir_dados>/workspace.json` e SHALL gravá-lo de forma atômica. O boot SHALL abrir o banco em `<workspace>/gangoy.sqlite` quando o ponteiro aponta para uma pasta existente. Sem ponteiro, ou com a pasta sumida, SHALL abrir o banco padrão, como no primeiro uso.

#### Scenario: Boot pelo ponteiro (teste automatizado)
- **WHEN** o ponteiro aponta para um workspace com banco e o servidor inicia
- **THEN** o banco aberto é o `gangoy.sqlite` desse workspace, e `workspace_caminho` vale o caminho do ponteiro

#### Scenario: Ponteiro para pasta inexistente (teste automatizado)
- **WHEN** o ponteiro aponta para uma pasta que não existe
- **THEN** o boot abre o banco padrão e `GET /api/workspace` responde `pronto: false`

### Requirement: Unificação do banco legado
No boot sem ponteiro, quando o banco padrão tem `workspace_caminho` apontando para outra pasta existente, o app SHALL:
1. gravar um backup do banco padrão em `<padrão>/backups/`;
2. renomear um `gangoy.sqlite` já existente no destino para `.orfao-<data>.bak`;
3. copiar o banco padrão para o destino com `VACUUM INTO`;
4. gravar o ponteiro e abrir o banco do destino.

O banco padrão SHALL ficar intacto.

#### Scenario: Dados divididos unificados (teste automatizado)
- **WHEN** o banco padrão tem 2 projetos e `workspace_caminho` aponta para uma pasta com um `gangoy.sqlite` órfão vazio
- **THEN** depois do boot o banco aberto é o da pasta, com os 2 projetos; o órfão virou `.bak`; existe o backup; e o ponteiro aponta para a pasta

### Requirement: Banco levado ao workspace no primeiro uso
No primeiro uso, `PUT /api/workspace { caminho }` SHALL criar a estrutura, copiar o banco padrão para o destino, gravar o ponteiro, responder `200 { reiniciando: true }` e reiniciar a API. Um destino que já tem `gangoy.sqlite` SHALL ser recusado com 409 e a sugestão de usar "Abrir workspace existente".

#### Scenario: Primeiro uso grava o ponteiro (teste automatizado)
- **WHEN** o primeiro uso confirma uma pasta vazia
- **THEN** a pasta tem `gangoy.sqlite`, `projetos/` e `logs/`, o ponteiro aponta para ela e a API pede o reinício

### Requirement: Mover workspace
`POST /api/workspace/mover { caminho }` SHALL copiar o banco (com `VACUUM INTO`) e `projetos/` para o destino e conferir o `integrity_check`, o número de projetos e o número e o tamanho dos arquivos. No banco novo, SHALL trocar o caminho antigo pelo novo em `jobs.parametros` e em `workspace_caminho`. Por fim, SHALL gravar o ponteiro com `apagar_origem` e reiniciar a API. Em qualquer falha, SHALL apagar a cópia e manter o ponteiro.

#### Scenario: Mover sem perda (teste automatizado)
- **WHEN** um workspace com 2 projetos e arquivos de mídia é movido para uma pasta vazia, e o boot roda de novo
- **THEN** o destino tem o banco com os 2 projetos e os mesmos arquivos, os jobs apontam para o destino e a origem foi apagada

#### Scenario: Falha na conferência (teste automatizado)
- **WHEN** a contagem de arquivos no destino diverge
- **THEN** a resposta é erro em pt-BR, a cópia é apagada, o ponteiro continua igual e a origem continua intacta

### Requirement: Origem apagada no boot seguinte
Com `apagar_origem` no ponteiro, o boot SHALL apagar essa pasta só depois de abrir o banco do destino e de ele passar no `integrity_check`, e SHALL tirar o campo do ponteiro.

#### Scenario: Origem apagada depois de abrir o destino (teste automatizado)
- **WHEN** o ponteiro tem `apagar_origem` e o banco do destino abre íntegro
- **THEN** a pasta de origem é apagada e o ponteiro fica só com `caminho`

### Requirement: Recusas ao trocar o workspace
Mover SHALL ser recusado com 409 quando há job pendente ou executando e quando o destino existe e não está vazio. As respostas SHALL vir no formato de erro padrão, com sugestão.

#### Scenario: Jobs ativos e destino ocupado (teste automatizado)
- **WHEN** há um job executando, ou o destino tem um arquivo
- **THEN** a resposta é 409 com `erro` e `sugestao`, e nada é copiado

### Requirement: Abrir workspace existente
`POST /api/workspace/abrir { caminho }` SHALL aceitar só uma pasta com `gangoy.sqlite` que tenha a tabela `projetos` e passe no `integrity_check`. Fora disso, SHALL responder 422. No sucesso, SHALL gravar o ponteiro e reiniciar a API, sem copiar nem apagar nada.

#### Scenario: Abrir workspace de outra máquina (teste automatizado)
- **WHEN** o pedido aponta para a cópia de um workspace com 1 projeto
- **THEN** o ponteiro passa a apontar para ela; depois do reinício, o projeto aparece e o workspace anterior continua intacto

### Requirement: Reinício da API depois da troca
Depois de responder a uma troca de workspace, a API SHALL encerrar com o código 75. O main do Electron e o `scripts/dev.cjs` SHALL subi-la de novo quando a saída for 75. A tela SHALL esperar `GET /api/status` voltar e recarregar.

#### Scenario: Supervisor reinicia com 75 (teste automatizado)
- **WHEN** o processo da API sai com 75 e, depois, com 1
- **THEN** o supervisor sobe a API de novo só no primeiro caso

### Requirement: Seção Workspace na tela Sistema
A tela Sistema SHALL ter a seção "Workspace", com:
- o caminho atual;
- o botão "Mover workspace", que pede a pasta de destino;
- o botão "Abrir workspace existente".

Durante a troca, SHALL mostrar "Movendo…" e o aviso de reinício. Em erro, SHALL mostrar a mensagem e a sugestão.

#### Scenario: Botões e erro (teste automatizado)
- **WHEN** a API recusa mover com 409
- **THEN** a seção mostra o erro e a sugestão, e o caminho atual não muda

#### Scenario: Mover e voltar na tela (verificação na tela)
- **WHEN** o usuário move o workspace para uma pasta nova e depois o move de volta
- **THEN** depois de cada reinício os projetos, imagens e vídeos continuam abrindo, e a pasta antiga some
