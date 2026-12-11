# instancias-comfyui Specification

## Purpose
Uma instância do ComfyUI por placa de vídeo escolhida, na porta 8188 + índice da placa, com a fila de imagem e vídeo de IA dividida entre elas pelo tempo médio de cada placa, e o estado das placas na tela Sistema.

## Requirements

### Requirement: Placas do ComfyUI
A configuração `gpus_comfyui` SHALL guardar as placas (índices do `nvidia-smi`) em que o ComfyUI roda; o padrão é toda GPU com 12 GB ou mais, ou `["0"]` sem GPU no perfil. A porta de cada placa SHALL ser 8188 mais o índice da placa (GPU 0 na 8188, GPU 1 na 8189…), qualquer que seja a posição dela na lista, para que ligar ou desligar uma placa não mude a porta das outras. A variável `GANGOY_GPU_COMFYUI` SHALL fixar uma lista de um item.

#### Scenario: Padrão com duas placas (teste automatizado)
- **WHEN** o perfil traz duas GPUs de 16 GB e não há configuração salva
- **THEN** a lista efetiva é `["0","1"]`, com a placa `0` na porta 8188 e a `1` na 8189

### Requirement: Mudar as placas pela API
`PUT /api/recursos/gpus-comfyui` SHALL aceitar só índices existentes, sem repetição e com ao menos um, e SHALL responder `400` em pt-BR fora disso, sem mudar a configuração.

#### Scenario: Lista inválida (teste automatizado)
- **WHEN** chega `PUT /api/recursos/gpus-comfyui` com `["0","0"]` ou com uma placa que não existe
- **THEN** a resposta é `400` em pt-BR e a configuração não muda

### Requirement: Grupo de jobs do ComfyUI
`render_imagem` e `render_movimento` SHALL entrar na fila sem placa fixa, no grupo do ComfyUI. Uma placa livre do grupo SHALL pegar o próximo pendente (interativo antes de batch, depois o mais antigo), salvo quando outra placa ocupada terminaria esse job antes pelo tempo estimado; aí ela SHALL esperar. Ao começar, o job SHALL gravar a placa em `gpu` e usar só a instância dessa placa.

#### Scenario: Duas placas em paralelo (teste automatizado)
- **WHEN** há duas placas no grupo, sem histórico de tempo, e chegam dois `render_imagem`
- **THEN** cada placa executa um, ao mesmo tempo, e cada job grava a sua placa e usa a URL da porta dela

#### Scenario: Placa lenta espera (teste automatizado)
- **WHEN** a placa `0` leva em média 75 s por `render_movimento` e está a 10 s de terminar, a placa `1` leva em média 139 s e está livre, e resta um `render_movimento` pendente
- **THEN** a placa `1` não pega o job, e a placa `0` o executa ao terminar o atual

#### Scenario: Uma placa só (teste automatizado)
- **WHEN** a lista efetiva é `["1"]` e chegam um `render_imagem` e um `render_movimento`
- **THEN** os dois executam na placa `1`, em série

### Requirement: Tempo estimado por placa
O tempo estimado de um job numa placa SHALL ser a média das durações dos últimos 20 jobs concluídos com o mesmo `nome` naquela placa; sem histórico, SHALL valer a média da outra placa para o mesmo `nome` e, sem nenhum histórico, o mesmo valor para todas as placas (o que faz a placa livre sempre pegar o job). O fim estimado de uma placa ocupada SHALL ser o início do job atual mais o tempo estimado dele.

#### Scenario: Média por placa e por tipo (teste automatizado)
- **WHEN** a placa `0` concluiu três `render_imagem` de 4, 5 e 6 s e nenhum na placa `1`
- **THEN** o tempo estimado de `render_imagem` é 5 s nas duas placas

### Requirement: Placas na tela Sistema
A tela Sistema SHALL mostrar uma linha por GPU com nome, VRAM, se o ComfyUI roda nela (chave liga/desliga), a porta, o estado da instância (`ativo`, `parado`, `iniciando`, `erro`) e o tempo médio de imagem e de vídeo de IA naquela placa. Mudar a chave SHALL salvar a lista e subir ou encerrar só a instância daquela placa, sem mexer nas outras (o encerramento vale só para instância que o app lançou). A tela SHALL NOT repetir a lista de modelos.

#### Scenario: Desligar uma placa (teste automatizado)
- **WHEN** a lista é `["0","1"]` e o usuário desliga a placa `1` na tela, com a API falsa
- **THEN** a tela envia `["0"]` e a linha da placa `1` passa a mostrar o ComfyUI parado

#### Scenario: Duas instâncias reais (verificação na tela)
- **WHEN** o app inicia com as duas placas ligadas e o usuário renderiza as imagens de um episódio
- **THEN** a tela Sistema mostra as duas instâncias ativas, e as imagens saem das duas placas (coluna `gpu` dos jobs com `0` e `1`)

### Requirement: Job de candidata no grupo do ComfyUI
O job `render_referencia` SHALL entrar na fila sem placa fixa, no grupo do ComfyUI, com as mesmas regras de escolha de placa e de tempo estimado dos outros jobs do grupo, gravando a placa em `gpu` ao começar e usando só a instância dessa placa.

#### Scenario: Candidatas nas duas placas (teste automatizado)
- **WHEN** há duas placas no grupo, sem histórico de tempo, e chegam os 4 jobs `render_referencia` de uma ficha
- **THEN** as duas placas executam ao mesmo tempo, dois jobs por vez, e cada job usa a URL da porta da sua placa
