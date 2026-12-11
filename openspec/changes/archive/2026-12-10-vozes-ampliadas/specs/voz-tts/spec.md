## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Voz para os personagens sem voz dos projetos existentes
Na inicialização, depois de semear as vozes padrão, o backend SHALL dar voz aos personagens sem voz dos projetos existentes, pela regra "Voz exclusiva e adequada do personagem", percorrendo os personagens de cada projeto na ordem de criação (o mais antigo primeiro). Personagem que já tem voz SHALL NOT ser alterado, mesmo com voz repetida. Fichas de objeto e de cenário SHALL ser ignoradas. O ajuste SHALL ser idempotente, e as cenas dos personagens que ganharam voz ficam desatualizadas.

#### Scenario: Série travada ganha voz (teste automatizado)
- **WHEN** um projeto de canal `pt` tem três homens adultos, os dois primeiros com `padrao-adulto_m1` e `padrao-adulto_m2` e o terceiro sem voz, e o backend inicia
- **THEN** o terceiro recebe `voxcpm/padrao-adulto_m3`, os outros não mudam, e iniciar de novo não muda nada

#### Scenario: Voz repetida preservada (teste automatizado)
- **WHEN** um projeto tem "Ana" e "Bia" com a mesma voz e o backend inicia
- **THEN** as duas continuam com essa voz

## REMOVED Requirements

### Requirement: Troca das vozes antigas
**Reason**: O banco da reconstrução nasce do esquema novo e não tem ids de voz do Kokoro, do ElevenLabs nem sem prefixo.
**Migration**: Nenhuma. Um id sem o prefixo `voxcpm/` continua recusado na síntese, com erro em pt-BR ("Catálogo de vozes do VoxCPM2").

### Requirement: Ajuste das vozes dos projetos existentes
**Reason**: Tirar na inicialização a voz repetida desfaz o reaproveitamento da voz menos usada. O que sobra do ajuste (dar voz a quem está sem) fica em "Voz para os personagens sem voz dos projetos existentes".
**Migration**: Nenhuma. Personagens com voz repetida mantêm a voz; os sem voz recebem uma na inicialização.
