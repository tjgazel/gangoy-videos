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
- O personagem SHALL receber a voz pela regra "Voz exclusiva e adequada do personagem", só entre as vozes padrão; depois, "Ajuste das vozes dos projetos existentes" resolve as repetições.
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
- No modo "personagens", quando o falante for um personagem existente, SHALL usar a voz desse personagem. Um personagem sem voz SHALL fazer a síntese falhar com a mensagem "<nome> está sem voz" e a sugestão de criar ou escolher uma voz, sem cair na voz do narrador.
- Um falante desconhecido usa a voz do narrador.
- O id devolvido SHALL vir no formato qualificado `voxcpm/<id>`.

#### Scenario: Resolução de voz (teste automatizado)
- **WHEN** o modo é "personagens" e a cena tem o falante "Ana", com voz `voxcpm/abc`
- **THEN** a voz usada é `voxcpm/abc`. Com o falante "narrador" ou no modo "narrado", é a voz do narrador

#### Scenario: Personagem sem voz (teste automatizado)
- **WHEN** o modo é "personagens" e o falante "Rui" não tem voz
- **THEN** a síntese falha com "Rui está sem voz", e nenhum áudio é gerado com a voz do narrador

### Requirement: Gênero salvo na voz
Cada voz devolvida por `GET /api/vozes` SHALL trazer o `genero` salvo na voz do VoxCPM2. Uma voz sem gênero salvo SHALL trazer `genero: null`.

#### Scenario: Gênero salvo (teste automatizado)
- **WHEN** há uma voz desenhada com gênero `masculino` e outra sem gênero
- **THEN** a resposta traz `masculino` e `null`, respectivamente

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

### Requirement: Voz exclusiva e adequada do personagem
A escolha automática de voz para um personagem SHALL usar como candidatas só as vozes do VoxCPM2 do workspace com o mesmo gênero e a mesma faixa etária do personagem (personagem sem faixa conta como adulto). SHALL tirar das candidatas:
- as vozes que outro personagem do mesmo projeto já usa;
- a voz do narrador do projeto;
- as vozes padrão de narrador (`padrao-narrador_m` e `padrao-narrador_f`).

A voz escolhida SHALL ser a primeira candidata na ordem do catálogo (vozes padrão primeiro). Sem candidata, ou com o personagem sem gênero, o personagem SHALL ficar sem voz. A escolha SHALL ser determinística para o mesmo banco e o mesmo projeto.

#### Scenario: Vozes diferentes no mesmo projeto (teste automatizado)
- **WHEN** o banco tem as 14 vozes padrão e três personagens femininas adultas novas recebem voz em sequência no mesmo projeto
- **THEN** a primeira recebe `voxcpm/padrao-adulto_f1`, a segunda `voxcpm/padrao-adulto_f2` e a terceira fica sem voz

#### Scenario: Faixa e gênero respeitados (teste automatizado)
- **WHEN** o banco só tem vozes adultas e o enredo cria um menino criança
- **THEN** o menino fica sem voz, em vez de receber uma voz adulta

#### Scenario: Narrador fora (teste automatizado)
- **WHEN** o narrador do projeto usa `voxcpm/padrao-adulto_m1` e um homem adulto novo recebe voz
- **THEN** ele recebe `voxcpm/padrao-adulto_m2`, e nunca uma voz `padrao-narrador_*`

#### Scenario: Banco vazio ou sem gênero (teste automatizado)
- **WHEN** o banco está vazio, ou o personagem não tem gênero
- **THEN** o personagem fica sem voz

### Requirement: Bloqueio de áudio e vídeo sem voz
No modo "personagens", enquanto algum personagem do projeto estiver sem voz, o backend SHALL recusar com 409 e mensagem em pt-BR que cita os personagens sem voz e sugere criar ou escolher uma voz:
- gerar o áudio de cenas (todas ou uma);
- gerar o vídeo de cenas (uma ou os pendentes);
- gerar a mídia do episódio ou de uma cena;
- exportar o projeto.

A geração de roteiro e de imagens SHALL continuar liberada. No modo "narrado" não há bloqueio.

#### Scenario: Áudio recusado (teste automatizado)
- **WHEN** o projeto no modo "personagens" tem "Rui" sem voz e o editor pede o áudio de uma cena
- **THEN** a resposta é 409 com a mensagem citando "Rui" e nenhum job é enfileirado

#### Scenario: Vídeo e exportação recusados (teste automatizado)
- **WHEN** o mesmo projeto pede o vídeo de uma cena, a mídia do episódio ou a exportação
- **THEN** cada pedido responde 409 citando "Rui"

#### Scenario: Imagens liberadas e modo narrado (teste automatizado)
- **WHEN** o mesmo projeto pede só as imagens, ou um projeto no modo "narrado" com personagem sem voz pede áudio
- **THEN** o pedido é aceito

#### Scenario: Liberado depois da voz (teste automatizado)
- **WHEN** "Rui" recebe uma voz exclusiva e o áudio é pedido de novo
- **THEN** o job é enfileirado

### Requirement: Ajuste das vozes dos projetos existentes
Na inicialização, o backend SHALL aplicar a regra de voz exclusiva aos projetos existentes, percorrendo os personagens de cada projeto na ordem de criação (o mais antigo primeiro):
- o primeiro dono de uma voz a mantém;
- um personagem cuja voz já tem dono no projeto, ou é a do narrador, ou é uma voz padrão de narrador, perde essa voz;
- todo personagem sem voz recebe uma voz pela regra "Voz exclusiva e adequada do personagem" ou fica sem voz.

O ajuste SHALL ser idempotente, e as cenas dos personagens cuja voz mudou ficam desatualizadas.

#### Scenario: Voz dividida (teste automatizado)
- **WHEN** um projeto tem "Ana" e "Bia" (femininas adultas) com `voxcpm/padrao-adulto_f1` e "Caio" (masculino adulto) com `voxcpm/padrao-narrador_m`
- **THEN** "Ana" mantém a voz, "Bia" recebe `voxcpm/padrao-adulto_f2` e "Caio" recebe `voxcpm/padrao-adulto_m1`; rodar de novo não muda nada

#### Scenario: Sem voz livre (teste automatizado)
- **WHEN** um projeto tem três homens adultos com a mesma voz
- **THEN** os dois primeiros ficam com `padrao-adulto_m1` e `padrao-adulto_m2` (na ordem de criação), e o terceiro fica sem voz
