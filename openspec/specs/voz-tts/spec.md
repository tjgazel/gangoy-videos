# voz-tts Specification

## Purpose
Motor de voz Kokoro-TTS local (pt-BR) com instalação idempotente, síntese de
áudio por cena como job na fila e resolução de voz por modo do projeto e
falante da cena.

## Requirements

### Requirement: Síntese de todas as vozes do projeto
`POST /api/voz/:id` SHALL enfileirar um job `sintetizar_voz` por cena do projeto e responder `202 { jobs: [{ id, referencia }] }` sem esperar a síntese, e `GET /api/voz/:id/estado` SHALL devolver o status por cena (pendente, executando, concluido, erro, interrompido), atualizado via SSE `job_atualizado`. Cada job SHALL reportar a etapa ("Sintetizando fala", "Gravando áudio") e o progresso.

#### Scenario: Todas as cenas enfileiradas (F3, teste automatizado)
- **WHEN** `POST /api/voz/:id` é chamado num projeto com N cenas
- **THEN** a resposta é 202 com N jobs `sintetizar_voz` de referência `voz:<id>:cena_<ordem>`, e o estado por cena reflete o status de cada job depois que o executor os conclui

#### Scenario: Projeto sem cenas (F3, teste automatizado)
- **WHEN** `POST /api/voz/:id` é chamado num projeto sem enredo gerado
- **THEN** a resposta é erro com mensagem em pt-BR orientando gerar o enredo

### Requirement: Síntese de cenas selecionadas
`POST /api/voz/:id` SHALL aceitar o corpo opcional `{ cenas: number[] }` e, quando presente, enfileirar a síntese apenas dessas cenas; sem corpo, todas as cenas. Cena inexistente na lista SHALL recusar o pedido com 400 em pt-BR sem enfileirar nada.

#### Scenario: Só as cenas pedidas (change 6, teste automatizado)
- **WHEN** o pedido traz `{ cenas: [2] }` num projeto de 3 cenas
- **THEN** a resposta é 202 com um único job de referência `voz:<id>:cena_2`

#### Scenario: Cena inexistente (change 6, teste automatizado)
- **WHEN** o pedido traz `{ cenas: [9] }` num projeto de 3 cenas
- **THEN** a resposta é 400 com mensagem em pt-BR e nenhum job é criado

### Requirement: Data do áudio por cena
`GET /api/voz/:id/estado` SHALL devolver, por cena, `atualizado_em` (data de modificação do `audio.wav` em ISO 8601, ou null sem áudio), para a interface recarregar o player após nova síntese.

#### Scenario: Data presente (change 6, teste automatizado)
- **WHEN** a cena 1 tem `audio.wav` e a cena 2 não
- **THEN** a cena 1 traz `atualizado_em` em ISO 8601 e a cena 2 traz null

### Requirement: Cena sem fala
Uma cena SHALL ser considerada sem fala quando o texto falado (`texto_fala`, ou a `descricao` se `texto_fala` for nulo) é vazio depois de remover os espaços das pontas. A cena sem fala SHALL sair em silêncio: nenhum motor de voz é chamado e nenhum `audio.wav` é gravado para ela, e isso não é erro. A etapa `voz` do pipeline SHALL contar só as cenas com fala, e a montagem SHALL não exigir áudio das cenas sem fala.

#### Scenario: Job de cena sem fala (teste automatizado)
- **WHEN** o job `sintetizar_voz` roda para uma cena com `texto_fala` ""
- **THEN** o job termina `concluido` com progresso 100, o motor de voz não é chamado e nenhum `audio.wav` é gravado

#### Scenario: Rota sem corpo pula cenas sem fala (teste automatizado)
- **WHEN** `POST /api/voz/:id` é chamado sem corpo num projeto de 3 cenas em que a cena 2 não tem fala
- **THEN** a resposta é 202 com jobs só para as cenas 1 e 3

#### Scenario: Rota recusa cena sem fala pedida (teste automatizado)
- **WHEN** `POST /api/voz/:id` é chamado com `{ "cenas": [1, 2] }` e a cena 2 não tem fala
- **THEN** a resposta é 400 com "A cena 2 não tem fala para sintetizar." e nenhum job é criado

#### Scenario: Pipeline só com cenas com fala (teste automatizado)
- **WHEN** um projeto tem 3 cenas, a 2 sem fala, e as cenas 1 e 3 têm áudio
- **THEN** a etapa `voz` fica `pronta` com `feitas` 2 e `total` 2, e a montagem não exige áudio da cena 2

#### Scenario: Roteiro sem falas (teste automatizado)
- **WHEN** nenhuma cena do projeto tem fala
- **THEN** a etapa `voz` fica `pronta` com `feitas` e `total` 0 e `motivo` "Roteiro sem falas."

#### Scenario: Cena sem fala na tela (teste automatizado)
- **WHEN** a etapa Voz mostra uma cena sem fala
- **THEN** a linha traz o chip "Sem fala", sem botão "Sintetizar esta cena" nem player, e a cena não entra em "Sintetizar pendentes" nem em "Sintetizar todas"

### Requirement: Fala sem rubrica na síntese
Antes de sintetizar, o texto da cena SHALL passar por `limpar_rubrica`. A função:
- SHALL tirar travessões e meias-riscas do início;
- SHALL cortar a atribuição feita com verbo de elocução, quando ele vem depois de um travessão ou de uma vírgula. A lista de verbos é a do design (D2).

A narração sem travessão SHALL ficar igual.

#### Scenario: Diálogo com atribuição (teste automatizado)
- **WHEN** a fala é "— É a mesma música — disse ela, baixinho."
- **THEN** o texto sintetizado é "É a mesma música."

#### Scenario: Narração preservada (teste automatizado)
- **WHEN** a fala é "Ele disse que ia chover."
- **THEN** o texto sintetizado é igual ao original

### Requirement: Troca das vozes antigas
Na inicialização, depois de semear as vozes padrão, o backend SHALL trocar toda voz de narrador ou de personagem que não comece com `voxcpm/` por uma voz padrão.
- O personagem SHALL receber a voz pela regra "Rodízio de vozes por gênero e faixa", só entre as vozes padrão.
- O narrador SHALL receber `voxcpm/padrao-narrador_m` quando a voz antiga for masculina pelo id Kokoro (`pm_...`). Em qualquer outro caso, SHALL receber `voxcpm/padrao-narrador_f`.

A troca SHALL NOT apagar áudio nem mexer em `cenas.voz_audio`, e SHALL ser idempotente.

#### Scenario: Projeto antigo trocado (teste automatizado)
- **WHEN** o backend inicia com um projeto de narrador `pf_dora`, um personagem masculino criança com `kokoro/pm_alex@tom+3` e uma personagem feminina adulta com `eleven/abc123`
- **THEN** o narrador fica `voxcpm/padrao-narrador_f`, o menino fica `voxcpm/padrao-crianca_m1` e a mulher fica `voxcpm/padrao-adulto_f1`. O `audio.wav` das cenas continua no lugar

#### Scenario: Cenas antigas desatualizadas (teste automatizado)
- **WHEN** uma cena tem `voz_audio: "pf_dora"` e o narrador foi trocado
- **THEN** a cena aparece desatualizada

#### Scenario: Segunda inicialização (teste automatizado)
- **WHEN** o backend reinicia depois da troca
- **THEN** nenhuma voz muda de novo

### Requirement: Catálogo de vozes do VoxCPM2
`GET /api/vozes` SHALL devolver o catálogo das vozes do VoxCPM2 no formato `{ vozes, avisos }`.
- Cada voz SHALL trazer: `id` qualificado `voxcpm/<id>`, `provedor`, `voice_id`, `nome`, `idioma`, `genero`, `faixa_etaria`, `origem` e `padrao`.
- Um id sem prefixo, ou com um prefixo diferente de `voxcpm/`, SHALL ser recusado com erro em pt-BR.
- Com o VoxCPM2 indisponível, `vozes` SHALL ser vazio e `avisos` SHALL dizer o motivo. Sem placa NVIDIA com 8 GB, o aviso SHALL dizer que a voz exige uma.
- A resposta SHALL ser 200, nunca 500.

#### Scenario: Catálogo com o VoxCPM2 (teste automatizado)
- **WHEN** o VoxCPM2 está pronto e há uma voz desenhada salva
- **THEN** a resposta traz `voxcpm/<id>` com `provedor: "voxcpm"`, `origem: "design"`, idioma `pt-BR`, gênero e faixa etária

#### Scenario: Sem GPU compatível (teste automatizado)
- **WHEN** a sonda do VoxCPM2 informa que não há GPU NVIDIA com 8 GB
- **THEN** a resposta é 200 com `vozes: []` e um aviso em pt-BR que cita a exigência de 8 GB

#### Scenario: Prefixo recusado (teste automatizado)
- **WHEN** uma cena tem a voz `pf_dora` ou `eleven/abc123`
- **THEN** a síntese falha com erro em pt-BR, sem chamar nenhum motor

### Requirement: Síntese da cena pelo VoxCPM2
O sistema SHALL enfileirar um job `sintetizar_voz` por cena, e o job SHALL sintetizar pelo VoxCPM2.
- O áudio SHALL ser salvo em `projetos/<alias>/cena_<ordem>/audio.wav`, no formato WAV mono, 16 bits, 24 kHz.
- Uma cena sem `texto_fala` SHALL usar a `descricao`.
- Se o motor falhar, o job SHALL ficar em erro com mensagem e sugestão em pt-BR e SHALL preservar o `audio.wav` anterior.
- Uma cena sem fala SHALL continuar saindo em silêncio.

#### Scenario: Síntese bem-sucedida (teste automatizado)
- **WHEN** um job `sintetizar_voz` roda com a voz `voxcpm/padrao-adulto_m1` e o motor falso responde ok
- **THEN** o motor recebe a descrição e a semente da voz, e o áudio é salvo em `projetos/<alias>/cena_<ordem>/audio.wav`

#### Scenario: Motor indisponível (teste automatizado)
- **WHEN** um job `sintetizar_voz` roda sem o VoxCPM2 pronto
- **THEN** o job falha com `mensagem` e `sugestao` em pt-BR, e o `audio.wav` anterior é preservado

### Requirement: Resolução da voz da cena
A síntese SHALL usar a voz do narrador quando o modo do projeto for "narrado" ou o falante da cena for "narrador".
- No modo "personagens", quando o falante for um personagem existente, SHALL usar a voz desse personagem. Um personagem sem voz usa a voz do narrador.
- Um falante desconhecido usa a voz do narrador.
- O id devolvido SHALL vir no formato qualificado `voxcpm/<id>`.

#### Scenario: Resolução de voz (teste automatizado)
- **WHEN** o modo é "personagens" e a cena tem o falante "Ana", com voz `voxcpm/abc`
- **THEN** a voz usada é `voxcpm/abc`. Com o falante "narrador" ou no modo "narrado", é a voz do narrador. Um personagem sem voz usa a voz do narrador

### Requirement: Gênero salvo na voz
Cada voz devolvida por `GET /api/vozes` SHALL trazer o `genero` salvo na voz do VoxCPM2. Uma voz sem gênero salvo SHALL trazer `genero: null`.

#### Scenario: Gênero salvo (teste automatizado)
- **WHEN** há uma voz desenhada com gênero `masculino` e outra sem gênero
- **THEN** a resposta traz `masculino` e `null`, respectivamente

### Requirement: Rodízio de vozes por gênero e faixa
A escolha automática de voz para um personagem SHALL considerar como banco as vozes do VoxCPM2 do workspace, com o gênero e a faixa etária salvos em cada uma. A escolha segue estas regras:
- os candidatos são as vozes do banco com o mesmo gênero e a mesma faixa etária do personagem (personagem sem faixa conta como adulto);
- sem voz da faixa, valem as vozes adultas do gênero;
- a voz do narrador do projeto e as vozes padrão de narrador (`padrao-narrador_m` e `padrao-narrador_f`) saem dos candidatos quando sobra pelo menos um outro candidato;
- personagem sem gênero, ou gênero sem nenhuma voz, usa o banco inteiro;
- a voz escolhida é o candidato de índice `k mod n`, onde `n` é o número de candidatos e `k` é quantos personagens do projeto já usam alguma voz candidata;
- banco vazio não atribui voz.

A escolha SHALL ser determinística para o mesmo banco e o mesmo projeto.

#### Scenario: Rodízio dentro do gênero e da faixa (teste automatizado)
- **WHEN** o banco tem as 14 vozes padrão e três personagens femininas adultas novas recebem voz em sequência
- **THEN** a primeira recebe `voxcpm/padrao-adulto_f1`, a segunda `voxcpm/padrao-adulto_f2` e a terceira volta para `voxcpm/padrao-adulto_f1`

#### Scenario: Criança e adulto (teste automatizado)
- **WHEN** com as vozes padrão são criados um menino criança e um homem idoso
- **THEN** o menino recebe uma voz `padrao-crianca_m*` e o homem recebe uma voz `padrao-idoso_m*`

#### Scenario: Sem voz do gênero ou banco vazio (teste automatizado)
- **WHEN** um personagem masculino é criado num banco que só tem vozes femininas e, depois, outro num banco vazio
- **THEN** o primeiro recebe uma voz do banco inteiro e o segundo fica sem voz

### Requirement: Prévia da voz
`POST /api/vozes/previa` com `{ voz, texto? }` SHALL sintetizar pelo VoxCPM2 a frase pedida e devolver o áudio WAV. Sem `texto`, SHALL usar uma frase fixa em português.
- O `texto` SHALL ter de 1 a 300 caracteres. Fora disso, a resposta SHALL ser 400.
- Cada pedido SHALL gravar um arquivo temporário único na pasta temporária do workspace, nunca no projeto, e SHALL apagá-lo ao terminar a resposta.
- Requisições simultâneas SHALL NOT sobrescrever o áudio uma da outra.
- Falha na síntese SHALL devolver 422 com erro e sugestão.

#### Scenario: Prévia sintetizada (teste automatizado)
- **WHEN** `POST /api/vozes/previa` recebe `{ voz: "voxcpm/padrao-narrador_f", texto: "Boa noite." }` com o motor falso respondendo ok
- **THEN** a resposta é 200 com `Content-Type: audio/wav`, e o motor recebeu o texto e a voz

#### Scenario: Prévia com falha (teste automatizado)
- **WHEN** o motor falha
- **THEN** a resposta é 422 com `erro` e `sugestao`

#### Scenario: Prévias simultâneas e texto inválido (teste automatizado)
- **WHEN** quatro prévias são pedidas ao mesmo tempo e, depois, uma prévia chega com mais de 300 caracteres
- **THEN** cada uma das quatro grava um caminho temporário distinto. A última recebe 400, sem gerar áudio

### Requirement: Voz fixa por dono
Cada voz de narrador ou de personagem SHALL ser persistida como id qualificado `voxcpm/<id>`. O mesmo dono SHALL usar a mesma voz em todas as cenas e episódios até o usuário trocar. Trocar a voz de um dono com áudio SHALL marcar as cenas desse dono como desatualizadas. O narrador de um projeto novo SHALL ser `voxcpm/padrao-narrador_f`.

#### Scenario: Voz salva qualificada (teste automatizado)
- **WHEN** o usuário salva a voz do narrador como `voxcpm/abc`
- **THEN** o projeto grava `voxcpm/abc`, e a leitura devolve o mesmo id

#### Scenario: Troca invalida (teste automatizado)
- **WHEN** o personagem "Ana" tinha `voxcpm/padrao-adulto_f1` com áudio e passa a `voxcpm/padrao-adulto_f2`
- **THEN** as cenas de "Ana" aparecem desatualizadas

#### Scenario: Narrador padrão (teste automatizado)
- **WHEN** um projeto é criado sem voz de narrador
- **THEN** o narrador fica `voxcpm/padrao-narrador_f`
