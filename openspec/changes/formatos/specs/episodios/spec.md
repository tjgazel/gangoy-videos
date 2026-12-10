## MODIFIED Requirements

### Requirement: Prompt do plano
O prompt da fase 1 SHALL pedir episódios de cerca de `duracao_min` minutos (±1), a duração da forma no formato da série, e `ceil(duracao_min × 60 / 90)` momentos por episódio.

#### Scenario: Prompt com alvo e momentos (teste automatizado)
- **WHEN** a fase 1 roda numa série com `duracao_min` 5 no formato
- **THEN** o prompt pede episódios de cerca de 5 min e 4 momentos por episódio

### Requirement: Duração do episódio com tolerância
`duracao_min`, do formato da série, é a duração alvo do episódio, com tolerância de 1 min para mais ou para menos. Cada bloco SHALL ter o limite de `(duracao_min + 1) × 60 / blocos` segundos. Acima dele, o servidor SHALL primeiro encolher as cenas do bloco, 1 s por vez a partir da mais longa: as sem fala até 3 s e, depois, as faladas até o tempo da fala. Se mesmo assim passar, o bloco SHALL ir para a nova tentativa e, falhando de novo, terminar em `erro` sem gravar cenas, interrompendo a cadeia.

#### Scenario: Bloco longo demais (teste automatizado)
- **WHEN** o limite do bloco é 60 s e o fake devolve, duas vezes, 13 cenas faladas cuja fala já exige 6 s cada (78 s)
- **THEN** o job do bloco termina em `erro`, citando o limite, os blocos anteriores continuam gravados e nenhum job seguinte é criado

#### Scenario: Bloco encaixado (teste automatizado)
- **WHEN** o limite do bloco é 60 s e o fake devolve cenas que somam 64 s, várias sem fala
- **THEN** as cenas sem fala são encurtadas até a soma caber em 60 s e o bloco é gravado sem erro

### Requirement: Episódio curto alongado
Depois do último bloco, se a soma do episódio ficar abaixo de `(duracao_min − 1) × 60`, com `duracao_min` do formato da série, o servidor SHALL alongar as cenas do episódio, 1 s por vez a partir da mais curta, até 6 s cada ou até chegar ao mínimo. Se ainda faltar, SHALL aceitar o episódio sem erro, e a listagem mostra a duração real.

#### Scenario: Episódio curto (teste automatizado)
- **WHEN** `duracao_min` vale 3 no formato e os blocos do episódio somam 100 s em 30 cenas de 3 a 4 s
- **THEN** as cenas são alongadas até a soma chegar a 120 s, e o job conclui sem erro

### Requirement: Normalização e nova tentativa na fase 2
Antes de validar a resposta da fase 2, o app SHALL normalizar cada cena:
- `texto_fala` ausente vira "";
- `duracao_s` é arredondada e fica entre 3 e 6, nunca abaixo de `ceil(palavras da fala × 60 / ppm) + 1` (o tempo da fala no ritmo do formato da série, com folga).

#### Scenario: Duração ajustada (teste automatizado)
- **WHEN** numa série com `ppm` 150 o fake devolve cenas com `duracao_s` 7, 2 e 4,6, e uma fala de 12 palavras com `duracao_s` 3
- **THEN** as cenas são gravadas com 6, 3, 5 e 6 s, sem erro

### Requirement: Fala longa dividida e nova tentativa
O prompt da fase 2 SHALL pedir falas de até `round(ppm / 60 × duracao_s)` palavras, com o `ppm` do formato da série. Depois da normalização, o servidor SHALL dividir em cenas seguidas uma fala com mais palavras que `round(ppm / 60 × d)`, sendo `d` a maior duração da faixa do projeto, cortando no fim de frase, no ponto e vírgula ou na vírgula mais perto do meio (ou no espaço, se não houver nenhum). As cenas resultantes SHALL ter o mesmo falante, a mesma descrição e o mesmo prompt visual, e cada uma SHALL ter a duração recalculada.

#### Scenario: Fala longa dividida (teste automatizado)
- **WHEN** numa série com `ppm` 150 em movimento por IA (máximo de 15 palavras), o fake devolve uma cena com uma fala de 24 palavras em duas frases
- **THEN** são gravadas duas cenas seguidas, cada uma com uma frase, o mesmo falante e duração de pelo menos 3 s
