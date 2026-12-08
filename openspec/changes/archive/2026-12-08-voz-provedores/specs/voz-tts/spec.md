# Spec Delta

## MODIFIED Requirements

### Requirement: Lista de vozes disponíveis
`GET /api/vozes` SHALL devolver o catálogo unificado dos provedores de voz
disponíveis no formato `{ vozes, avisos }`. Cada voz SHALL trazer `id` qualificado
pelo provedor (`kokoro/<id>` ou `eleven/<voice_id>`), `provedor`, `voice_id`, `nome`,
`idioma`, `genero`, `faixa_etaria`, `origem`, `disponivel`,
`custo_creditos_por_caractere` e `modelo_padrao`. Ids sem provedor SHALL ser tratados
como Kokoro. Provedor sem chave ou sem instalação SHALL ser omitido com um aviso em
`avisos`; a resposta SHALL ser 200, nunca 500. Sem nenhum provedor disponível, `vozes`
SHALL ser vazio e `avisos` SHALL orientar a configuração. As vozes derivadas do Kokoro
SHALL continuar entrando só quando todos os componentes estiverem instalados.

#### Scenario: Vozes com motor presente (F3, teste automatizado)
- **WHEN** `GET /api/vozes` é chamado com o Kokoro respondendo
- **THEN** a resposta lista vozes pt-BR com id qualificado, nome, provedor e metadados

#### Scenario: Vozes com motor ausente (F3, teste automatizado)
- **WHEN** `GET /api/vozes` é chamado sem o Kokoro instalado e sem chave do ElevenLabs
- **THEN** a resposta é 200 com `vozes: []` e um aviso em pt-BR

#### Scenario: Catálogo só com componentes presentes (teste automatizado)
- **WHEN** o motor lista `pf_dora` e `if_sara`, e o catálogo tem `pf_dora:60+if_sara:40` e `pf_dora:60+af_heart:40`
- **THEN** a resposta inclui a primeira voz derivada, com o nome do catálogo e `genero: "feminino"`, e não inclui a segunda

#### Scenario: Vozes por idade (teste automatizado)
- **WHEN** o motor lista `pf_dora` e `pm_alex`
- **THEN** a resposta inclui seis vozes com ajuste de tom, todas com `provedor: "kokoro"`: menina e menino de ~6 e ~12 anos com `faixa_etaria: "crianca"`, vovó e vovô com `faixa_etaria: "idoso"`

#### Scenario: Catálogo com os dois provedores (teste automatizado)
- **WHEN** o Kokoro lista `pf_dora` e o ElevenLabs lista `abc123`, e os dois estão disponíveis
- **THEN** a resposta traz `kokoro/pf_dora` e `eleven/abc123`, cada um com provedor, idioma, gênero, faixa, origem e custo por caractere

#### Scenario: Provedor ausente (teste automatizado)
- **WHEN** a chave do ElevenLabs não está configurada e o Kokoro está instalado
- **THEN** a resposta é 200 só com as vozes Kokoro e um aviso de que o ElevenLabs não está configurado

#### Scenario: Id legado (teste automatizado)
- **WHEN** o catálogo recebe `pf_dora` sem prefixo
- **THEN** a voz é devolvida como `kokoro/pf_dora`, com `provedor: "kokoro"` e `voice_id: "pf_dora"`

### Requirement: Síntese de voz por cena
O sistema SHALL enfileirar um job `sintetizar_voz` por cena. O job SHALL escolher o
adaptador pelo provedor do id qualificado: Kokoro local para `kokoro/...` e ElevenLabs
para `eleven/...`. O áudio SHALL ser salvo em `projetos/<alias>/cena_<ordem>/audio.wav`
no formato WAV mono, 16 bits, 24 kHz. Cena sem `texto_fala` SHALL usar a `descricao`.
Falha do provedor SHALL deixar o job em erro com mensagem e sugestão em pt-BR, preservar
o `audio.wav` anterior e SHALL NOT trocar o provedor em silêncio. Cena sem fala SHALL
continuar saindo em silêncio, sem chamar nenhum provedor.

#### Scenario: Síntese bem-sucedida (F3, teste automatizado)
- **WHEN** um job `sintetizar_voz` roda com a voz `kokoro/pm_alex` e o adaptador Kokoro responde ok
- **THEN** o adaptador recebe `pm_alex` e o áudio é salvo em `projetos/<alias>/cena_<ordem>/audio.wav`

#### Scenario: Motor ausente (F3, teste automatizado)
- **WHEN** um job `sintetizar_voz` roda com a voz `kokoro/pm_alex` sem o Kokoro instalado
- **THEN** o job falha com `mensagem` e `sugestao` em pt-BR orientando a instalação

#### Scenario: Síntese ElevenLabs (teste automatizado)
- **WHEN** um job `sintetizar_voz` roda com a voz `eleven/abc123` e o adaptador ElevenLabs responde ok
- **THEN** o adaptador recebe `abc123` e o `audio.wav` é gravado no formato normalizado

#### Scenario: Falha sem fallback (teste automatizado)
- **WHEN** a síntese de uma cena com voz `eleven/abc123` falha
- **THEN** o job fica em erro com mensagem em pt-BR, o `audio.wav` anterior é preservado e o adaptador Kokoro não é chamado

### Requirement: Resolução de voz por projeto e cena
A voz usada na síntese SHALL ser a do narrador quando o modo do projeto for "narrado"
ou o falante da cena for "narrador"; quando o modo for "personagens" e o falante for um
personagem existente, a voz desse personagem (personagem sem voz usa a voz do narrador);
falante desconhecido usa a voz do narrador. O id devolvido SHALL ser normalizado para o
formato qualificado; um id legado sem `/` SHALL ser tratado como `kokoro/<id>`.

#### Scenario: Resolução de voz (F3, teste automatizado)
- **WHEN** o modo é "personagens" e a cena tem falante "Ana" com voz `pm_alex`
- **THEN** a voz usada é `kokoro/pm_alex`; com falante "narrador" ou modo "narrado", a voz do narrador; personagem sem voz usa a voz do narrador

#### Scenario: Id ElevenLabs preservado (teste automatizado)
- **WHEN** o personagem "Ana" tem voz `eleven/abc123`
- **THEN** a resolução devolve `eleven/abc123`, sem acrescentar prefixo Kokoro

### Requirement: Gênero da voz
Cada voz devolvida por `GET /api/vozes` SHALL trazer `genero` vindo do metadado do
catálogo. Para uma voz Kokoro sem metadado explícito, o segundo caractere do id nativo
continua valendo: `f` → `feminino`, `m` → `masculino` e qualquer outro → `null`.

#### Scenario: Gênero derivado do id (teste automatizado)
- **WHEN** o motor lista as vozes `pf_dora`, `pm_alex` e `xx` sem metadado de gênero
- **THEN** a resposta traz `feminino`, `masculino` e `null`, respectivamente

#### Scenario: Gênero pelo metadado (teste automatizado)
- **WHEN** o catálogo traz `eleven/abc123` com gênero `masculino`
- **THEN** a resposta traz `masculino`, mesmo que o id nativo não tenha marca de gênero

#### Scenario: Gênero desconhecido (teste automatizado)
- **WHEN** o catálogo traz `eleven/xyz` sem gênero
- **THEN** a resposta traz `genero: null`

### Requirement: Prévia de voz
`POST /api/vozes/previa` com `{ voz, texto? }` SHALL sintetizar a frase pedida (ou uma
frase fixa em português quando `texto` estiver ausente) e devolver o áudio WAV. O
`texto` SHALL ter de 1 a 300 caracteres; fora disso, a resposta SHALL ser 400. Cada
pedido SHALL gravar um arquivo temporário único na pasta temporária do workspace, nunca
no projeto, e SHALL apagá-lo ao terminar a resposta. Requisições simultâneas SHALL NOT
sobrescrever o áudio uma da outra. Falha na síntese SHALL devolver 422 com erro e
sugestão.

#### Scenario: Prévia sintetizada (teste automatizado)
- **WHEN** `POST /api/vozes/previa` recebe `{ voz: "kokoro/pf_dora" }` com o TTS falso respondendo ok
- **THEN** a resposta é 200 com `Content-Type: audio/wav`, e o adaptador recebeu a frase fixa e a voz `pf_dora`

#### Scenario: Prévia com falha (teste automatizado)
- **WHEN** o adaptador devolve `ok: false`
- **THEN** a resposta é 422 com `erro` e `sugestao`

#### Scenario: Prévia com texto (teste automatizado)
- **WHEN** `POST /api/vozes/previa` recebe `{ voz: "kokoro/pf_dora", texto: "Boa noite." }`
- **THEN** a resposta é 200 com `Content-Type: audio/wav`, e o adaptador recebeu o texto "Boa noite." e a voz `pf_dora`

#### Scenario: Quatro prévias simultâneas (teste automatizado)
- **WHEN** quatro prévias são pedidas ao mesmo tempo para vozes diferentes
- **THEN** cada uma grava um caminho temporário distinto e nenhuma sobrescreve a outra

#### Scenario: Texto inválido (teste automatizado)
- **WHEN** a prévia recebe `texto` com mais de 300 caracteres
- **THEN** a resposta é 400 com mensagem em pt-BR e nenhum áudio é gerado

### Requirement: Síntese com voz misturada
A síntese SHALL aceitar um id de voz Kokoro no formato `id:peso+id:peso` (pesos
inteiros positivos). O estilo usado SHALL ser a média dos estilos dos componentes,
ponderada pelos pesos normalizados. O idioma da fonemização SHALL continuar `pt-br`.
Com id qualificado, `kokoro/pf_dora:60+if_sara:40` SHALL significar provedor Kokoro e
id misturado `pf_dora:60+if_sara:40`. Componente ausente, peso inválido ou id fora do
formato SHALL devolver `ok: false` com erro e sugestão, sem gerar áudio. O formato
misturado SHALL NOT ser aceito para o provedor ElevenLabs.

#### Scenario: Média ponderada dos estilos (teste automatizado)
- **WHEN** a ponte recebe `kokoro/voz_a:75+voz_b:25`, com os estilos de `voz_a` e `voz_b` em pesos falsos
- **THEN** o estilo passado ao motor é `0,75 × a + 0,25 × b`, e o idioma é `pt-br`

#### Scenario: Componente ausente (teste automatizado)
- **WHEN** a ponte recebe `kokoro/pf_dora:50+xx_nada:50`
- **THEN** a resposta é `ok: false`, com o erro citando `xx_nada`, e nenhum arquivo é gravado

#### Scenario: Mistura recusada no ElevenLabs (teste automatizado)
- **WHEN** a síntese recebe `eleven/abc123:50+def456:50`
- **THEN** a síntese falha com erro citando que a mistura é só do Kokoro, sem chamar o adaptador

## ADDED Requirements

### Requirement: Provedor fixo por personagem e papel
Cada voz de narrador ou personagem SHALL ser persistida como id qualificado. O mesmo
dono SHALL usar o mesmo provedor em todas as cenas e episódios até o usuário trocar.
Trocar o provedor de um dono com áudio SHALL marcar as cenas desse dono como
desatualizadas e mostrar o aviso de continuidade; trocar apenas a grafia legada
(`pf_dora` para `kokoro/pf_dora`) SHALL NOT invalidar. O narrador de um projeto novo
SHALL continuar em `kokoro/pf_dora` até o usuário salvar outra voz.

#### Scenario: Voz salva qualificada (teste automatizado)
- **WHEN** o usuário salva a voz do narrador como `eleven/abc123`
- **THEN** o projeto grava `eleven/abc123` e a leitura devolve o mesmo id

#### Scenario: Prefixo não invalida (teste automatizado)
- **WHEN** uma cena antiga tem `voz_audio: "pf_dora"` e a voz atual é `kokoro/pf_dora`
- **THEN** a assinatura da voz é a mesma e a cena não aparece desatualizada

#### Scenario: Troca de provedor invalida (teste automatizado)
- **WHEN** o personagem "Ana" tinha `kokoro/pf_dora` com áudio e passa a `eleven/abc123`
- **THEN** as cenas de "Ana" aparecem desatualizadas e a tela mostra o aviso de continuidade

#### Scenario: Narrador padrão (teste automatizado)
- **WHEN** um projeto é criado sem voz de narrador
- **THEN** o narrador fica `kokoro/pf_dora`

### Requirement: Síntese pelo provedor ElevenLabs
Quando `ELEVENLABS_API_KEY` estiver configurada, o sistema SHALL listar as vozes
disponíveis na conta/biblioteca e SHALL sintetizar com o `voice_id` escolhido, enviando
texto, voz e modelo. A chave SHALL NOT aparecer em resposta, log ou mensagem de erro.
Sem chave, o provedor SHALL ficar indisponível com aviso e o app SHALL continuar
funcionando com o Kokoro. Timeout e cancelamento SHALL encerrar a requisição.

#### Scenario: Chave configurada (teste automatizado)
- **WHEN** a chave está presente e o cliente HTTP falso devolve áudio
- **THEN** a síntese envia o texto, o `voice_id` e o modelo, e grava o áudio normalizado

#### Scenario: Sem chave (teste automatizado)
- **WHEN** a chave não está configurada
- **THEN** o provedor não aparece no catálogo, há um aviso, e nenhuma chamada HTTP é feita

#### Scenario: Cancelamento (teste automatizado)
- **WHEN** o job é cancelado durante a síntese ElevenLabs
- **THEN** a requisição é abortada e o job termina como cancelado, sem gravar áudio

### Requirement: Normalização do áudio do provedor
Todo áudio vindo de um provedor de nuvem SHALL ser convertido para WAV mono, 16 bits,
24 kHz com o ffmpeg do app antes de virar `audio.wav`. Sem o ffmpeg, a síntese de nuvem
SHALL falhar com erro e sugestão de instalação. O áudio do Kokoro SHALL continuar no
formato atual.

#### Scenario: Normalização (teste automatizado)
- **WHEN** o adaptador ElevenLabs grava um MP3 44,1 kHz e o ffmpeg falso responde ok
- **THEN** o ffmpeg é chamado para WAV mono 16 bits 24 kHz e o `audio.wav` final é esse

#### Scenario: Sem ffmpeg (teste automatizado)
- **WHEN** a voz é `eleven/abc123` e o ffmpeg não está instalado
- **THEN** a síntese falha com mensagem em pt-BR orientando instalar o ffmpeg, sem gravar `audio.wav`

### Requirement: Consumo de voz
Cada síntese concluída SHALL registrar provedor, modelo, caracteres, créditos e data.
`GET /api/projetos/:id/voz/custo` SHALL devolver o previsto (soma dos caracteres do
roteiro atual por provedor) e o realizado no mês, com créditos, reais e restante da cota
configurada. A interface SHALL avisar em 80% da cota. A síntese em lote com qualquer
cena de voz paga SHALL exigir `confirmar_custo: true`; sem isso, a resposta SHALL ser
422 com o resumo de custo e nenhum job SHALL ser criado.

#### Scenario: Consumo agregado (teste automatizado)
- **WHEN** o mês tem duas sínteses ElevenLabs de 1.000 e 500 caracteres
- **THEN** o realizado traz 1.500 caracteres, 1.500 créditos e o restante da cota descontado

#### Scenario: Lote sem confirmação (teste automatizado)
- **WHEN** `POST /api/voz/:id` tenta sintetizar um projeto com voz ElevenLabs sem `confirmar_custo`
- **THEN** a resposta é 422 com o resumo de custo e nenhum job é criado

#### Scenario: Lote com confirmação (teste automatizado)
- **WHEN** o mesmo pedido envia `confirmar_custo: true`
- **THEN** a resposta é 202 e os jobs são enfileirados

#### Scenario: Aviso de 80% (teste automatizado)
- **WHEN** o realizado chega a 80% da cota mensal
- **THEN** a resposta de custo traz o indicador de alerta e a interface mostra o aviso
