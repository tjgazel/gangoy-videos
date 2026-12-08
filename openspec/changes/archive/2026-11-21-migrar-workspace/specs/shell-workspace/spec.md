# Spec Delta

## ADDED Requirements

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
