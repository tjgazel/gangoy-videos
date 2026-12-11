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

### Requirement: Catálogo de vozes do VoxCPM2
`GET /api/vozes` SHALL devolver o catálogo das vozes do VoxCPM2 no formato `{ vozes, avisos }`.
- Cada voz SHALL trazer: `id` qualificado `voxcpm/<id>`, `provedor`, `voice_id`, `nome`, `idioma` (`pt`, `en` ou nulo), `genero`, `faixa_etaria`, `origem` e `padrao`. A voz padrão clonada SHALL trazer também `fonte`, `licenca` e `link_fonte`.
- Um id sem prefixo, ou com um prefixo diferente de `voxcpm/`, SHALL ser recusado com erro em pt-BR.
- Com o VoxCPM2 indisponível, `vozes` SHALL ser vazio e `avisos` SHALL dizer o motivo. Sem placa NVIDIA com 8 GB, o aviso SHALL dizer que a voz exige uma.
- A resposta SHALL ser 200, nunca 500.

#### Scenario: Catálogo com o VoxCPM2 (teste automatizado)
- **WHEN** o VoxCPM2 está pronto e há uma voz desenhada pelo usuário, `padrao-adulto_f1` e `padrao-en_adulto_f1` (clonada)
- **THEN** a resposta traz as três com `provedor: "voxcpm"`, gênero e faixa etária: a do usuário com `origem: "design"` e `idioma` nulo, a segunda com `idioma: "pt"`, e a terceira com `idioma: "en"`, `origem: "clonada"`, `fonte` e `licenca`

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
Cada voz de narrador ou de personagem SHALL ser persistida como id qualificado `voxcpm/<id>`. O mesmo dono SHALL usar a mesma voz em todas as cenas e episódios até o usuário trocar. Trocar a voz de um dono com áudio SHALL marcar as cenas desse dono como desatualizadas. O narrador de um projeto novo SHALL ser a voz padrão de narrador feminina do idioma do canal da série: `voxcpm/padrao-narrador_f` em canal `pt` ou sem canal, e `voxcpm/padrao-en_narrador_f` em canal `en`. Mudar o idioma do canal SHALL NOT trocar a voz de nenhum dono.

#### Scenario: Voz salva qualificada (teste automatizado)
- **WHEN** o usuário salva a voz do narrador como `voxcpm/abc`
- **THEN** o projeto grava `voxcpm/abc`, e a leitura devolve o mesmo id

#### Scenario: Troca invalida (teste automatizado)
- **WHEN** o personagem "Ana" tinha `voxcpm/padrao-adulto_f1` com áudio e passa a `voxcpm/padrao-adulto_f2`
- **THEN** as cenas de "Ana" aparecem desatualizadas

#### Scenario: Narrador padrão (teste automatizado)
- **WHEN** um projeto é criado sem voz de narrador num canal `pt` e outro num canal `en`
- **THEN** o primeiro fica com `voxcpm/padrao-narrador_f` e o segundo com `voxcpm/padrao-en_narrador_f`

#### Scenario: Idioma do canal trocado (teste automatizado)
- **WHEN** o canal de uma série com narrador e personagens com voz passa de `pt` para `en`
- **THEN** as vozes do narrador e dos personagens continuam as mesmas

### Requirement: Voz exclusiva e adequada do personagem
A escolha automática de voz para um personagem SHALL usar como candidatas só as vozes do VoxCPM2 do workspace com o mesmo gênero e a mesma faixa etária do personagem (personagem sem faixa conta como adulto) e que servem ao idioma do canal da série (requisito "Idioma da voz"). SHALL tirar das candidatas:
- a voz do narrador do projeto;
- as vozes padrão de narrador, dos dois idiomas.

A voz escolhida SHALL ser:
1. a primeira candidata que nenhum outro personagem do projeto usa, na ordem do catálogo (vozes padrão primeiro);
2. sem candidata livre, a candidata usada por menos personagens do projeto; no empate, a primeira na ordem do catálogo.

Sem nenhuma candidata, ou com o personagem sem gênero, o personagem SHALL ficar sem voz; a escolha SHALL NOT cair em outra faixa, outro gênero nem outro idioma. A escolha SHALL ser determinística para o mesmo banco e o mesmo projeto. A escolha manual continua exclusiva: o usuário SHALL NOT poder dar a um personagem a voz de outro personagem ou do narrador do mesmo projeto.

#### Scenario: Vozes diferentes no mesmo projeto (teste automatizado)
- **WHEN** o banco tem as vozes padrão e quatro personagens femininas adultas novas recebem voz em sequência numa série de canal `pt`
- **THEN** elas recebem `voxcpm/padrao-adulto_f1`, `f2`, `f3` e `f4`, nessa ordem

#### Scenario: Reaproveita a menos usada (teste automatizado)
- **WHEN** a mesma série ganha a quinta e a sexta personagens femininas adultas
- **THEN** a quinta recebe `voxcpm/padrao-adulto_f1` e a sexta `voxcpm/padrao-adulto_f2`, e nenhuma fica sem voz

#### Scenario: Conjunto do idioma do canal (teste automatizado)
- **WHEN** um homem adulto novo recebe voz numa série de canal `en`
- **THEN** ele recebe `voxcpm/padrao-en_adulto_m1`, e nunca uma voz do conjunto `pt`

#### Scenario: Faixa e gênero respeitados (teste automatizado)
- **WHEN** o banco só tem vozes adultas e o enredo cria um menino criança
- **THEN** o menino fica sem voz, em vez de receber uma voz adulta

#### Scenario: Narrador fora (teste automatizado)
- **WHEN** o narrador do projeto usa `voxcpm/padrao-adulto_m1` e cinco homens adultos novos recebem voz
- **THEN** eles recebem `padrao-adulto_m2`, `m3`, `m4`, `m2` e `m3`, e nunca a voz do narrador nem uma voz padrão de narrador

#### Scenario: Banco vazio ou sem gênero (teste automatizado)
- **WHEN** o banco está vazio, ou o personagem não tem gênero
- **THEN** o personagem fica sem voz

#### Scenario: Escolha manual continua exclusiva (teste automatizado)
- **WHEN** "Ana" usa `voxcpm/padrao-adulto_f1` e o usuário tenta salvar essa voz em "Bia"
- **THEN** a resposta é o erro em pt-BR que cita "Ana"; e salvar outro campo de um personagem que já tem voz repetida é aceito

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

### Requirement: Voz para os personagens sem voz dos projetos existentes
Na inicialização, depois de semear as vozes padrão, o backend SHALL dar voz aos personagens sem voz dos projetos existentes, pela regra "Voz exclusiva e adequada do personagem", percorrendo os personagens de cada projeto na ordem de criação (o mais antigo primeiro). Personagem que já tem voz SHALL NOT ser alterado, mesmo com voz repetida. Fichas de objeto e de cenário SHALL ser ignoradas. O ajuste SHALL ser idempotente, e as cenas dos personagens que ganharam voz ficam desatualizadas.

#### Scenario: Série travada ganha voz (teste automatizado)
- **WHEN** um projeto de canal `pt` tem três homens adultos, os dois primeiros com `padrao-adulto_m1` e `padrao-adulto_m2` e o terceiro sem voz, e o backend inicia
- **THEN** o terceiro recebe `voxcpm/padrao-adulto_m3`, os outros não mudam, e iniciar de novo não muda nada

#### Scenario: Voz repetida preservada (teste automatizado)
- **WHEN** um projeto tem "Ana" e "Bia" com a mesma voz e o backend inicia
- **THEN** as duas continuam com essa voz
