## ADDED Requirements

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

## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: Rodízio de vozes por gênero e faixa
**Reason**: O rodízio repetia vozes e caía em vozes de outra faixa ou do narrador.
**Migration**: Ver o requisito "Voz exclusiva e adequada do personagem".
