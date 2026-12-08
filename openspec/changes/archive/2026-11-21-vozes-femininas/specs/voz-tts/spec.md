# Spec Delta

## MODIFIED Requirements

### Requirement: Lista de vozes disponíveis
`GET /api/vozes` SHALL devolver as vozes expostas pelo motor (id + nome amigável), seguidas das
vozes do catálogo de vozes derivadas cujos componentes estão todos na lista do motor. Com o motor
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

### Requirement: Voz por gênero em round-robin
A escolha automática de voz para um personagem SHALL seguir estas regras:
- os candidatos são as vozes do banco com o mesmo gênero do personagem;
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

## ADDED Requirements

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
