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
