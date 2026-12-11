## MODIFIED Requirements

### Requirement: Geração de enredo via Ollama
O módulo de enredo SHALL montar os prompts em pt-BR, chamar o Ollama (injetável) e validar cada resposta com o contrato da fase antes de gravar. A geração SHALL ter duas fases:
- **Fase 1:** devolve `enredo`, `personagens[]` e `episodios[]`. Em resposta válida, o sistema SHALL, numa única transação: salvar o `enredo`, substituir os episódios, apagar as cenas anteriores, zerar `num_cenas` e sincronizar o cast.
- **Fase 2, uma por episódio:** devolve `cenas[]` e SHALL listar os personagens já cadastrados no projeto. Cada cena do contrato SHALL ter `texto_fala` (string; vazia quando a cena é só visual), `falante` (string não vazia: "narrador" ou o nome de um personagem, existente ou novo) e `duracao_s` (inteiro dentro da faixa do visual do projeto). Em resposta válida, o sistema SHALL, numa única transação: gravar as cenas do episódio, atualizar `num_cenas` com o total de cenas do projeto e criar os falantes novos.

Em resposta inválida, em qualquer fase, SHALL registrar o job como `erro`, com `mensagem` em pt-BR e `sugestao`, sem alterar o que já estava gravado antes daquele job.

#### Scenario: Resposta válida (F1 C-4, teste automatizado)
- **WHEN** um Ollama fake devolve JSON válido nas duas fases
- **THEN** o `enredo` é salvo no projeto e as cenas são criadas em ordem

#### Scenario: Cena com fala (F3, teste automatizado)
- **WHEN** um Ollama fake devolve cena com `texto_fala` e `falante` válidos
- **THEN** as cenas criadas trazem `texto_fala` e `falante` na listagem `GET /api/projetos/:id/cenas`

#### Scenario: Cena só visual (teste automatizado)
- **WHEN** um Ollama fake devolve uma cena com `texto_fala` ""
- **THEN** a cena é gravada com fala vazia e sai em silêncio na voz e na montagem

#### Scenario: Falante inexistente (F3, teste automatizado)
- **WHEN** um Ollama fake devolve uma cena cujo `falante` não é "narrador" nem um personagem do projeto
- **THEN** o job conclui sem erro e um personagem com esse nome é criado com origem `modelo` (antes: `erro`)

#### Scenario: Resposta inválida (F1 C-4, teste automatizado)
- **WHEN** um Ollama fake devolve JSON inválido na fase 2 duas vezes seguidas, como uma cena sem `descricao`
- **THEN** o job do episódio termina em `erro` com `mensagem` em pt-BR e `sugestao`, e as cenas dos episódios anteriores continuam gravadas

#### Scenario: Regeneração (F1 DT-5, teste automatizado)
- **WHEN** o enredo de um projeto é gerado de novo
- **THEN** os episódios e as cenas anteriores são substituídos, sem histórico

### Requirement: Duração por cena
Cada cena SHALL carregar `duracao_s` (inteiro dentro da faixa do visual do projeto, padrão 5), decidida pelo modelo; o prompt do bloco SHALL pedir a faixa do visual, e a renderização SHALL usar a duração da cena no lugar de `duracao_cena_s` do projeto, salvo quando o pedido de render informar a duração explicitamente.

#### Scenario: Duração gravada (teste automatizado)
- **WHEN** um Ollama fake devolve uma cena com `duracao_s: 4`
- **THEN** a listagem `GET /api/projetos/:id/cenas` traz essa cena com `duracao_s: 4`

#### Scenario: Render usa a duração da cena (teste automatizado)
- **WHEN** uma cena `video_ia` com `duracao_s: 3` é renderizada sem duração no pedido, num projeto com `duracao_cena_s: 5`
- **THEN** o vídeo da cena é pedido com 3 s

#### Scenario: Duração visível na etapa Cenas (verificação na tela)
- **WHEN** o usuário abre a tela de um episódio com cenas geradas
- **THEN** cada card de cena mostra a sua duração em segundos

#### Scenario: Cena longa com movimento suave (teste automatizado)
- **WHEN** num projeto em `livro_ilustrado` o Ollama fake devolve uma cena com `duracao_s: 10`
- **THEN** a cena é gravada com 10 s; num projeto em `realista`, a mesma resposta é recusada e pedida de novo

### Requirement: Ritmo de fala pelo formato
O prompt do bloco SHALL pedir, para cada cena, fala de no máximo `round(ppm / 60 × duracao_s)` palavras, usando o `ppm` do formato da série, e SHALL citar o máximo para a maior duração da faixa do visual do projeto. O prompt SHALL NOT citar limite em caracteres.

#### Scenario: Limite de palavras no prompt (teste automatizado)
- **WHEN** o prompt do bloco é montado numa série com `ppm` 150 num visual com vídeo IA (cenas de 3 a 6 s)
- **THEN** o prompt pede no máximo 15 palavras para uma cena de 6 s e não menciona caracteres por fala

## ADDED Requirements

### Requirement: Tipo da cena escolhido pelo modelo
O prompt do bloco SHALL pedir por cena o `tipo` (`grafico`, `imagem` ou `video_ia`), com um exemplo de cada tipo permitido e a proporção de gráficos e de vídeo IA do `estilo_cena` do formato da série. Um tipo com proporção 0, e `video_ia` num visual sem vídeo IA, SHALL ficar fora do pedido. Toda cena SHALL manter `prompt_visual`, e tipo ausente SHALL virar `imagem`.

#### Scenario: Pedido pelo formato (teste automatizado)
- **WHEN** o prompt do bloco é montado num projeto `desenho_2d` com `proporcao_grafico` 0,3 e `proporcao_video_ia` 0,1
- **THEN** o prompt pede `tipo`, traz um exemplo de `grafico` e um de `imagem` e não oferece `video_ia`

### Requirement: Tetos de tipo pelo formato
Antes de gravar o bloco, o servidor SHALL corrigir os tipos com `teto(p, total) = 0` se `p = 0`, senão `max(1, floor(p × total))`, sendo `total` as cenas do episódio até o fim do bloco: `video_ia` SHALL virar `imagem` num visual sem vídeo IA ou além de `teto(proporcao_video_ia, total)` no episódio; `grafico` SHALL virar `imagem` além de `teto(proporcao_grafico, total)`, com gráfico inválido ou com modelo fora de `estilo_cena.graficos`. Os excedentes SHALL ser corrigidos na ordem em que aparecem.

#### Scenario: Teto de vídeo IA pelo formato (teste automatizado)
- **WHEN** num projeto `realista` com `proporcao_video_ia` 0,2 o Ollama fake devolve no bloco 1 12 cenas, das quais as cenas 2, 5 e 9 são `video_ia`
- **THEN** as cenas 2 e 5 são gravadas como `video_ia` e a 9 como `imagem`

#### Scenario: Visual sem vídeo IA (teste automatizado)
- **WHEN** num projeto `desenho_2d` o Ollama fake devolve uma cena `video_ia`
- **THEN** a cena é gravada como `imagem`, e o prompt do bloco não oferecia `video_ia`

#### Scenario: Gráfico fora do formato (teste automatizado)
- **WHEN** o formato lista só `cartela` e `numero`, e o Ollama fake devolve uma cena `grafico` `lista` válida e outra `numero` sem `valor`
- **THEN** as duas cenas são gravadas como `imagem`, com o `prompt_visual` que veio, e o job conclui sem erro

#### Scenario: Formato sem gráficos (teste automatizado)
- **WHEN** o formato tem `proporcao_grafico` 0 e o Ollama fake devolve uma cena `grafico` `cartela` válida
- **THEN** a cena é gravada como `imagem`, e o prompt do bloco não oferecia `grafico`

### Requirement: Gráfico e efeito sonoro na resposta da cena
A cena da resposta do bloco SHALL aceitar `grafico` (pelos modelos da spec `graficos-cena`, com textos no idioma do canal) e o par opcional `efeito_en`/`efeito_pt`, descrevendo o som só quando a cena tem um som claro. Pelo `estilo_cena.efeitos` do formato: `nenhum` SHALL deixar o efeito fora do pedido e gravar os dois nulos; `poucos` SHALL manter só os primeiros `teto(0,2, total)` efeitos do episódio; `frequentes` SHALL manter todos. Sem efeito, os dois SHALL ser gravados nulos.

#### Scenario: Cena com gráfico e efeito (teste automatizado)
- **WHEN** num formato com efeitos `frequentes` o Ollama fake devolve uma cena `grafico` `cartela` com `efeito_en` "whoosh" e `efeito_pt` "zunido"
- **THEN** a listagem traz a cena com `tipo` `grafico`, o `grafico` e os dois textos do efeito; outra cena sem efeito vem com os dois nulos

#### Scenario: Poucos efeitos (teste automatizado)
- **WHEN** num formato com efeitos `poucos` o Ollama fake devolve, no bloco 1, 10 cenas e efeito nas cenas 1, 3, 4 e 8
- **THEN** só as cenas 1 e 3 ficam com efeito; num formato com `nenhum`, nenhuma fica

### Requirement: Clima da música na resposta do bloco
O prompt do bloco SHALL levar o `clima_musica` do formato como clima geral e pedir `musica` `{ clima_en, clima_pt }` para o trecho do bloco. O servidor SHALL gravar em `episodios.musica` o item `{ bloco, cena_inicial, clima_en, clima_pt }`, com `cena_inicial` igual à primeira cena gravada no bloco, na mesma transação das cenas; o bloco 1 SHALL zerar a lista antes. Clima ausente ou inválido SHALL herdar o clima do bloco anterior; no bloco 1, o item SHALL ficar sem clima, sem erro no job.

#### Scenario: Clima gravado por bloco (teste automatizado)
- **WHEN** o Ollama fake devolve o bloco 1 com 4 cenas e clima "tense strings"/"cordas tensas", e o bloco 2 com 5 cenas e clima "warm piano"/"piano suave"
- **THEN** o episódio fica com dois itens, o bloco 1 na cena 1 e o bloco 2 na cena 5, cada um com os seus climas, e o prompt dos dois blocos trazia o `clima_musica` do formato

#### Scenario: Clima ausente (teste automatizado)
- **WHEN** o bloco 2 vem sem `musica` e o bloco 1 tinha "tense strings"
- **THEN** as cenas do bloco 2 são gravadas e o item do bloco 2 fica com "tense strings"
