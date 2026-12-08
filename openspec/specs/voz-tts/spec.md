# voz-tts Specification

## Purpose
Motor de voz Kokoro-TTS local (pt-BR) com instalação idempotente, síntese de
áudio por cena como job na fila e resolução de voz por modo do projeto e
falante da cena.

## Requirements

### Requirement: Kokoro-TTS como ferramenta instalável
O painel Ferramentas SHALL listar o Kokoro-TTS com status presente/ausente e ação idempotente que instala o pacote no Python embutido e os pesos do modelo (detectar → baixar/verificar → reportar). A ação repetida em sistema já instalado SHALL ser no-op. Uma falha SHALL exibir mensagem em pt-BR.

#### Scenario: Kokoro-TTS ausente (F3, teste automatizado)
- **WHEN** o painel verifica o Kokoro-TTS sem pacote nem pesos instalados
- **THEN** o status é "ausente" com mensagem em pt-BR indicando como o app instala

#### Scenario: Instalação idempotente (F3, teste automatizado)
- **WHEN** a ação de instalar é acionada e depois acionada de novo
- **THEN** a segunda vez é no-op e o status é "presente"

#### Scenario: Falha de instalação (F3, teste automatizado)
- **WHEN** a instalação falha (ex.: sem rede no download dos pesos)
- **THEN** o status é "ausente" com mensagem em pt-BR descrevendo a falha

### Requirement: Lista de vozes disponíveis
`GET /api/vozes` SHALL devolver as vozes expostas pelo motor (id + nome amigável), seguidas das
vozes do catálogo de vozes derivadas cujos componentes estão todos na lista do motor. Cada voz SHALL
trazer `faixa_etaria` (`crianca`, `adulto` ou `idoso`; as do motor são `adulto`). Com o motor
ausente a resposta SHALL ser 200 com lista vazia, nunca 500. A escolha de voz é livre; a lista é
informativa (padrão DT-7).

#### Scenario: Vozes com motor presente (F3, teste automatizado)
- **WHEN** `GET /api/vozes` é chamado com o motor respondendo
- **THEN** a resposta lista vozes pt-BR com id e nome

#### Scenario: Vozes com motor ausente (F3, teste automatizado)
- **WHEN** `GET /api/vozes` é chamado sem o motor instalado
- **THEN** a resposta é 200 com lista vazia

#### Scenario: Catálogo só com componentes presentes (teste automatizado)
- **WHEN** o motor lista `pf_dora` e `if_sara`, e o catálogo tem `pf_dora:60+if_sara:40` e `pf_dora:60+af_heart:40`
- **THEN** a resposta inclui a primeira voz derivada, com o nome do catálogo e `genero: "feminino"`, e não inclui a segunda

#### Scenario: Vozes por idade (teste automatizado)
- **WHEN** o motor lista `pf_dora` e `pm_alex`
- **THEN** a resposta inclui seis vozes com ajuste de tom: menina e menino de ~6 e ~12 anos com `faixa_etaria: "crianca"`, vovó e vovô com `faixa_etaria: "idoso"`, cada uma com o gênero da voz base

### Requirement: Síntese de voz por cena
O sistema SHALL enfileirar um job `sintetizar_voz` por cena, que sintetiza o
texto falado da cena e salva o áudio em `projetos/<alias>/cena_<ordem>/audio.wav`.
Cena sem `texto_fala` (enredo anterior à F3) SHALL usar a `descricao` como texto.

#### Scenario: Síntese bem-sucedida (F3, teste automatizado)
- **WHEN** um job `sintetizar_voz` é executado com motor, voz e texto válidos
- **THEN** o áudio é salvo em `projetos/<alias>/cena_<ordem>/audio.wav`

#### Scenario: Motor ausente (F3, teste automatizado)
- **WHEN** um job `sintetizar_voz` é executado sem o Kokoro-TTS instalado
- **THEN** o job falha com `mensagem` e `sugestao` em pt-BR orientando a instalação

### Requirement: Resolução de voz por projeto e cena
A voz usada na síntese SHALL ser a do narrador quando o modo do projeto for
"narrado" ou o falante da cena for "narrador"; quando o modo for
"personagens" e o falante for um personagem existente, a voz desse personagem
(personagem sem voz usa a voz do narrador); falante desconhecido usa a voz do
narrador.

#### Scenario: Resolução de voz (F3, teste automatizado)
- **WHEN** o modo é "personagens" e a cena tem falante "Ana" (voz `pm_alex`)
- **THEN** a voz usada é `pm_alex`; com falante "narrador" ou modo "narrado", a voz do narrador; personagem sem voz usa a voz do narrador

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

### Requirement: Gênero da voz
Cada voz devolvida por `GET /api/vozes` SHALL trazer `genero` derivado do segundo caractere do id: `f` → `feminino`, `m` → `masculino` e qualquer outro → `null`.

#### Scenario: Gênero derivado do id (teste automatizado)
- **WHEN** o motor lista as vozes `pf_dora`, `pm_alex` e `xx`
- **THEN** a resposta traz `feminino`, `masculino` e `null`, respectivamente

### Requirement: Voz por gênero em round-robin
A escolha automática de voz para um personagem SHALL seguir estas regras:
- os candidatos são as vozes do banco com o mesmo gênero e a mesma faixa etária do personagem (personagem sem faixa conta como adulto);
- sem voz da faixa, valem as vozes adultas do gênero;
- a voz do narrador do projeto sai dos candidatos quando sobra pelo menos um outro candidato;
- personagem sem gênero, ou gênero sem nenhuma voz, usa o banco inteiro como candidatos;
- a voz escolhida é o candidato de índice `k mod n`, onde `n` é o número de candidatos e `k` é quantos personagens do projeto já usam alguma voz candidata;
- banco vazio não atribui voz.

A escolha SHALL ser determinística para o mesmo banco e o mesmo projeto.

#### Scenario: Rodízio dentro do gênero (teste automatizado)
- **WHEN** o banco tem `pf_dora`, `pf_ana` e `pm_alex`, o narrador é `pm_alex`, e dois personagens femininos novos recebem voz em sequência
- **THEN** o primeiro recebe `pf_dora`, o segundo `pf_ana`, e um terceiro feminino volta para `pf_dora`

#### Scenario: Narrador fora do rodízio (teste automatizado)
- **WHEN** o banco tem `pf_dora` e `pf_dora:60+if_sara:40`, o narrador é `pf_dora`, e dois personagens femininos recebem voz; depois, num banco só com `pf_dora`, outro personagem feminino recebe voz
- **THEN** os dois primeiros recebem `pf_dora:60+if_sara:40`, e o do banco só com `pf_dora` recebe `pf_dora`

#### Scenario: Sem voz do gênero ou banco vazio (teste automatizado)
- **WHEN** um personagem masculino é criado num banco que só tem vozes femininas e, depois, outro num banco vazio
- **THEN** o primeiro recebe uma voz do banco inteiro e o segundo fica sem voz

#### Scenario: Criança e adulto (teste automatizado)
- **WHEN** o banco tem `pm_alex`, `pm_alex@tom+3` (criança) e `pm_alex@tom-2@vel0.92` (idoso), e são criados um menino criança e um homem adulto
- **THEN** o menino recebe `pm_alex@tom+3` e o homem adulto recebe `pm_alex`, nunca uma voz de criança ou de idoso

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

### Requirement: Síntese com voz misturada
A síntese SHALL aceitar um id de voz no formato `id:peso+id:peso` (pesos inteiros positivos).
O estilo usado SHALL ser a média dos estilos dos componentes, ponderada pelos pesos normalizados.
O idioma da fonemização SHALL continuar `pt-br`. Componente ausente, peso inválido ou id fora do
formato SHALL devolver `ok: false` com erro e sugestão, sem gerar áudio.

#### Scenario: Média ponderada dos estilos (teste automatizado)
- **WHEN** a ponte recebe `voz_a:75+voz_b:25`, com os estilos de `voz_a` e `voz_b` em pesos falsos
- **THEN** o estilo passado ao motor é `0,75 × a + 0,25 × b`, e o idioma é `pt-br`

#### Scenario: Componente ausente (teste automatizado)
- **WHEN** a ponte recebe `pf_dora:50+xx_nada:50`
- **THEN** a resposta é `ok: false`, com o erro citando `xx_nada`, e nenhum arquivo é gravado

### Requirement: Prévia de voz
`POST /api/vozes/previa` com `{ voz }` SHALL sintetizar uma frase fixa em português com essa voz e
devolver o áudio WAV. O arquivo SHALL ficar na pasta temporária do workspace, nunca no projeto.
Falha na síntese SHALL devolver 422 com erro e sugestão.

#### Scenario: Prévia sintetizada (teste automatizado)
- **WHEN** `POST /api/vozes/previa` recebe `{ voz: "pf_dora" }` com o TTS falso respondendo ok
- **THEN** a resposta é 200 com `Content-Type: audio/wav`, e o TTS recebeu a frase fixa e a voz `pf_dora`

#### Scenario: Prévia com falha (teste automatizado)
- **WHEN** o TTS falso devolve `ok: false`
- **THEN** a resposta é 422 com `erro` e `sugestao`

### Requirement: Voz com ajuste de tom
Um id de voz SHALL aceitar os sufixos `@tom<±n>` (semitons, de −6 a +6) e `@vel<x>` (velocidade, de 0.8 a 1.2). A síntese SHALL gerar o áudio com a voz base e aplicar o ajuste com o ffmpeg do app, mantendo o texto falado e o formato WAV. A prévia de voz SHALL usar o mesmo caminho. Sufixo fora da faixa SHALL ser recusado com erro e sugestão.

#### Scenario: Tom aplicado na cena (teste automatizado)
- **WHEN** a cena é sintetizada com a voz `pm_alex@tom+3` e o TTS e o ffmpeg falsos respondem ok
- **THEN** o TTS recebe a voz `pm_alex`, o ffmpeg recebe o ajuste de +3 semitons, e o `audio.wav` da cena é gravado

#### Scenario: Sufixo inválido (teste automatizado)
- **WHEN** a síntese recebe a voz `pm_alex@tom+9`
- **THEN** a síntese falha com erro citando a faixa de −6 a +6, sem chamar o TTS

#### Scenario: Ouvir a voz de criança (verificação na tela)
- **WHEN** o usuário ouve a prévia de "Menino 12 anos" e de "Menina 6 anos" no seletor
- **THEN** as duas soam como crianças, sem efeito de "esquilo"
