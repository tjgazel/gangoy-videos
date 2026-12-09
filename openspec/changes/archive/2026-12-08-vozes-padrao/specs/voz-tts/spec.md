## ADDED Requirements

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
- a voz do narrador do projeto sai dos candidatos quando sobra pelo menos um outro candidato;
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

## REMOVED Requirements

### Requirement: Lista de vozes disponíveis
**Reason**: Reescrito sem Kokoro e ElevenLabs.
**Migration**: Ver o requisito "Catálogo de vozes do VoxCPM2".

### Requirement: Síntese de voz por cena
**Reason**: Reescrito sem Kokoro e ElevenLabs.
**Migration**: Ver o requisito "Síntese da cena pelo VoxCPM2".

### Requirement: Resolução de voz por projeto e cena
**Reason**: Reescrito sem Kokoro e ElevenLabs.
**Migration**: Ver o requisito "Resolução da voz da cena".

### Requirement: Gênero da voz
**Reason**: Reescrito sem Kokoro e ElevenLabs.
**Migration**: Ver o requisito "Gênero salvo na voz".

### Requirement: Voz por gênero em round-robin
**Reason**: Reescrito sem Kokoro e ElevenLabs.
**Migration**: Ver o requisito "Rodízio de vozes por gênero e faixa".

### Requirement: Prévia de voz
**Reason**: Reescrito sem Kokoro e ElevenLabs.
**Migration**: Ver o requisito "Prévia da voz".

### Requirement: Provedor fixo por personagem e papel
**Reason**: Reescrito sem Kokoro e ElevenLabs.
**Migration**: Ver o requisito "Voz fixa por dono".

### Requirement: Kokoro-TTS como ferramenta instalável
**Reason**: O Kokoro sai do sistema. A voz passa a ser só do VoxCPM2.
**Migration**: As vozes Kokoro são trocadas pelas vozes padrão (requisito "Troca das vozes antigas"). A pasta `ferramentas/kokoro` pode ser apagada à mão.

### Requirement: Síntese com voz misturada
**Reason**: A mistura de estilos era só do Kokoro.
**Migration**: Para obter um timbre novo, o usuário desenha uma voz no VoxCPM2.

### Requirement: Voz com ajuste de tom
**Reason**: O ajuste de tom servia para criar crianças e idosos a partir de vozes adultas do Kokoro. As vozes padrão já trazem essas faixas.
**Migration**: Os ids com `@tom` e `@vel` são trocados pelas vozes padrão da mesma faixa.

### Requirement: Síntese pelo provedor ElevenLabs
**Reason**: O usuário decidiu não usar API paga de voz.
**Migration**: As vozes `eleven/...` são trocadas pelas vozes padrão. A chave salva é apagada (configuracao-provedores).

### Requirement: Normalização do áudio do provedor
**Reason**: Existia para o áudio de nuvem. O formato do VoxCPM2 já está no requisito "Síntese pelo VoxCPM2".
**Migration**: Nenhuma.

### Requirement: Consumo de voz
**Reason**: Sem provedor pago, não há crédito, cota nem confirmação de custo.
**Migration**: A migration 038 apaga `consumo_voz` e `consumo_voz_previa`. A síntese em lote deixa de exigir `confirmar_custo`.
