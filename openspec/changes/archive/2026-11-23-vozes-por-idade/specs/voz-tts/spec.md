# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
