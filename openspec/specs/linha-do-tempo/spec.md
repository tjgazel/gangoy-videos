# linha-do-tempo Specification

## Purpose
Guarda num JSON único e versionado toda a edição de um episódio (narração, cenas, legenda e, no futuro, música, efeitos e gráficos), para que preview e render leiam a mesma fonte de verdade.

## Requirements

### Requirement: Formato versionado da linha do tempo
A linha do tempo SHALL ser um JSON com `versao` (inteiro, hoje 1), `fps`, `largura`, `altura`, `duracao_s`, `estilo_legenda` e `trilhas`, cada trilha com `id`, `tipo` e `itens` com `inicio_s` e `fim_s`. Os tipos desta versão SHALL ser `narracao`, `cenas` e `legenda`. Arquivos SHALL ser caminhos relativos à pasta do projeto. JSON com `versao` maior que a suportada ou com tipo de trilha desconhecido SHALL ser recusado com erro em pt-BR.

#### Scenario: Versão futura recusada (teste automatizado)
- **WHEN** o contrato valida uma linha do tempo com `versao: 2`
- **THEN** a validação falha com mensagem em pt-BR que cita a versão não suportada

#### Scenario: Trilha desconhecida (teste automatizado)
- **WHEN** o contrato valida uma linha do tempo com uma trilha `tipo: "musica"` na versão 1
- **THEN** a validação falha citando o tipo de trilha

### Requirement: Montagem da linha do tempo pela narração
Montar a linha do tempo de um episódio SHALL colocar a fala de cada cena na trilha `narracao`, uma depois da outra com a pausa entre cenas, e SHALL dar a cada cena da trilha `cenas` o intervalo da sua fala: começa no início da fala da cena e termina no início da fala da seguinte (a última termina no fim da sua fala mais a pausa final). A duração do episódio SHALL ser o fim da última cena.

#### Scenario: Três cenas pela fala (teste automatizado)
- **WHEN** um episódio tem falas de 2,0 s, 3,0 s e 1,5 s, com pausa de 0,4 s e pausa final de 0,4 s
- **THEN** as cenas ficam em [0; 2,4], [2,4; 5,8] e [5,8; 7,7], a narração começa em 0, 2,4 e 5,8 e `duracao_s` é 7,7

#### Scenario: Cena sem fala (teste automatizado)
- **WHEN** a cena 2 de 3 não tem texto falado e o projeto tem duração de cena de 5 s
- **THEN** a cena 2 ocupa 5 s na trilha `cenas` e não tem item na trilha `narracao`

#### Scenario: Narração com pendências (teste automatizado)
- **WHEN** a montagem é pedida com uma cena com fala sem palavras
- **THEN** a resposta é 422 no formato `{ erro, sugestao, problemas }`, com um problema por cena pendente, e nada é gravado

### Requirement: Visual da cena na linha do tempo
Cada item da trilha `cenas` SHALL dizer o visual da cena: `video` (o vídeo de movimento por IA, com o último quadro congelado se for mais curto que a cena), `imagem` (a imagem da cena com o movimento Ken Burns escolhido, na duração toda da cena) ou `espera` (sem imagem nem vídeo).

#### Scenario: Vídeo mais curto que a fala (teste automatizado)
- **WHEN** a cena tem `video.mp4` de movimento por IA de 4 s e a fala ocupa 7 s
- **THEN** o item tem visual `video` com `congelar_final: true` e dura 7 s

#### Scenario: Cena sem imagem (teste automatizado)
- **WHEN** a cena não tem imagem nem vídeo
- **THEN** o item tem visual `espera`

### Requirement: Legenda por palavra na linha do tempo
A trilha `legenda` SHALL agrupar as palavras da narração em blocos de até `max_palavras` (padrão 4) e até 2 linhas de 42 caracteres, sem atravessar frases nem cenas, cada bloco com as suas palavras e os tempos absolutos de cada uma no episódio.

#### Scenario: Blocos por palavra (teste automatizado)
- **WHEN** uma cena que começa em 2,4 s tem a fala "A guerra começou em agosto." com 5 palavras
- **THEN** a trilha `legenda` tem 2 blocos (4 + 1 palavras) e a primeira palavra começa em 2,4 s mais o `inicio` dela na fala

### Requirement: Ajustes do usuário
O usuário SHALL poder mover o corte entre duas cenas em até 1,5 s para antes ou depois (o corte encaixa no início ou no fim da palavra mais próxima) e mudar o estilo da legenda do episódio. Os ajustes SHALL ser guardados e reaplicados quando a linha do tempo for montada de novo, exceto os cortes de cenas cuja voz mudou.

#### Scenario: Corte encaixado na palavra (teste automatizado)
- **WHEN** o usuário move o corte entre as cenas 1 e 2 em -0,7 s e a palavra mais próxima da cena 1 termina 0,6 s antes do corte
- **THEN** a cena 1 termina e a cena 2 começa 0,6 s antes, e a narração não muda

#### Scenario: Ajuste mantido ao remontar (teste automatizado)
- **WHEN** a linha do tempo é montada de novo depois de ressintetizar só a cena 3
- **THEN** o ajuste do corte entre as cenas 1 e 2 continua e o ajuste ligado à cena 3 é descartado

### Requirement: Persistência e API da linha do tempo
A linha do tempo SHALL ser guardada por projeto e episódio. A API SHALL ter `GET /api/projetos/:id/episodios/:n/linha-do-tempo` (a linha do tempo, `desatualizada` e as pendências; 404 sem ela), `POST .../linha-do-tempo` (monta e grava) e `PATCH .../linha-do-tempo` (ajustes, validados). Projeto ou episódio inexistente SHALL responder 404 com `{ erro }` em pt-BR.

#### Scenario: Montar e ler (teste automatizado)
- **WHEN** o cliente faz `POST` e depois `GET` da linha do tempo do episódio 1 com a narração completa
- **THEN** o `GET` devolve 200 com a mesma linha do tempo, `versao: 1` e `desatualizada: false`

#### Scenario: Ajuste inválido (teste automatizado)
- **WHEN** o `PATCH` pede mover um corte em 3 s
- **THEN** a resposta é 422 em pt-BR e a linha do tempo guardada não muda

### Requirement: Linha do tempo desatualizada
A linha do tempo SHALL ficar `desatualizada` quando a voz, a imagem, o vídeo ou o texto falado de alguma cena do episódio mudarem depois de ela ter sido montada, ou quando uma cena entrar ou sair do episódio.

#### Scenario: Voz ressintetizada (teste automatizado)
- **WHEN** a cena 2 é ressintetizada depois da montagem
- **THEN** o `GET` devolve `desatualizada: true`
