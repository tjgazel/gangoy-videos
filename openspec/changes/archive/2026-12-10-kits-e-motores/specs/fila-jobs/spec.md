## MODIFIED Requirements

### Requirement: Agendador por GPU
O agendador SHALL executar no máximo um job por placa; jobs em placas distintas SHALL rodar em paralelo e jobs na mesma placa SHALL rodar em série. Jobs do grupo do ComfyUI SHALL ir para a placa livre que os terminaria primeiro, conforme a spec `instancias-comfyui`.

#### Scenario: Série e paralelo (C-6, teste automatizado)
- **WHEN** dois jobs com demanda na mesma GPU são enfileirados, e depois dois jobs em GPUs distintas (testes com job de mock)
- **THEN** o primeiro par executa em série e o segundo em paralelo

### Requirement: Executor de jobs por GPU
O backend SHALL executar os pendentes da fila persistida com um worker por recurso (cada placa ou `compartilhada`): um job por recurso, recursos distintos em paralelo; em cada recurso, o próximo é o interativo mais antigo ou, sem interativo, o batch mais antigo. O worker de uma placa da lista do ComfyUI SHALL pegar tanto os jobs fixos na placa (como a voz configurada nela) quanto os do grupo do ComfyUI. `render_imagem` e `render_movimento` SHALL entrar no grupo do ComfyUI e gravar a placa ao começar. Job sem manipulador para o seu `nome` SHALL terminar em `erro` com mensagem em pt-BR.

#### Scenario: Série na mesma GPU e paralelo entre GPUs (teste automatizado)
- **WHEN** dois jobs da GPU `0` e um job da GPU `1` são enfileirados com manipuladores falsos controlados pelo teste
- **THEN** os dois jobs da GPU `0` nunca estão `executando` ao mesmo tempo e o job da GPU `1` executa em paralelo ao primeiro

#### Scenario: Interativo antes de batch (teste automatizado)
- **WHEN** a GPU está ocupada, um job batch e depois um interativo são enfileirados nela
- **THEN** ao liberar a GPU o interativo começa antes do batch

#### Scenario: Job sem manipulador (teste automatizado)
- **WHEN** um job com `nome` desconhecido é enfileirado
- **THEN** ele termina em `erro` com mensagem em pt-BR e o worker segue para o próximo

#### Scenario: Voz e imagem na mesma placa (teste automatizado)
- **WHEN** a voz está configurada na placa `1`, a lista do ComfyUI é `["0","1"]`, e são enfileirados um `sintetizar_voz` e dois `render_imagem`
- **THEN** a placa `1` nunca executa a voz e uma imagem ao mesmo tempo, e as imagens podem rodar na placa `0` em paralelo à voz

#### Scenario: Imagem e movimento no mesmo worker (teste automatizado)
- **WHEN** a lista do ComfyUI é `["1"]` e são enfileirados um `render_imagem` e um `render_movimento`
- **THEN** os dois jobs gravam `gpu = "1"` ao começar e nunca estão `executando` ao mesmo tempo

## REMOVED Requirements

### Requirement: Rotas de produção assíncronas
**Reason**: `POST /api/render/:id` (renderizar todas as cenas) sai; nenhuma tela pede o render de todas as cenas de uma vez.
**Migration**: Ver o requisito "Rotas de produção assíncronas por cena" desta spec.

## ADDED Requirements

### Requirement: Rotas de produção assíncronas por cena
`POST /api/render/:id/cena/:ordem`, `POST /api/voz/:id`, `POST /api/voz/:id/cena/:ordem` e `POST /api/exportar/:id` SHALL validar a entrada, enfileirar os jobs e responder `202 { jobs: [{ id, referencia }] }` sem esperar a execução. As validações existentes (404, 400, 422 de pré-condição) SHALL continuar síncronas. As rotas `POST /api/jobs/:id/iniciar`, `POST /api/jobs/:id/concluir` e `POST /api/render/:id` (renderizar todas as cenas) SHALL deixar de existir.

#### Scenario: Render da cena enfileira (teste automatizado)
- **WHEN** `POST /api/render/:id/cena/:ordem` é chamado numa cena válida
- **THEN** a resposta é 202 com o job `imagem:<id>:cena_<ordem>`, e o PNG aparece depois que o executor o conclui

#### Scenario: Rotas de transição removidas (teste automatizado)
- **WHEN** o cliente chama `POST /api/jobs/:id/iniciar`, `POST /api/jobs/:id/concluir` ou `POST /api/render/:id`
- **THEN** a resposta é 404
