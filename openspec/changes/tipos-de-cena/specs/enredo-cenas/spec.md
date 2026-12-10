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

## ADDED Requirements

### Requirement: Tipo da cena escolhido pelo modelo
O prompt do bloco SHALL pedir por cena o `tipo` (`grafico`, `imagem` ou `video_ia`), com um exemplo de cada tipo. Antes de gravar, o servidor SHALL corrigir: `video_ia` vira `imagem` quando o visual não permite vídeo IA e além de `max(1, floor(n_cenas / 6))` cenas `video_ia` no episódio (excedentes na ordem em que aparecem); `grafico` com gráfico inválido vira `imagem`; tipo ausente vira `imagem`. Toda cena SHALL manter `prompt_visual`.

#### Scenario: Limite de vídeo IA (teste automatizado)
- **WHEN** num projeto `realista` o Ollama fake devolve 12 cenas, das quais as cenas 2, 5 e 9 são `video_ia`
- **THEN** as cenas 2 e 5 são gravadas como `video_ia` e a 9 como `imagem`

#### Scenario: Visual sem vídeo IA (teste automatizado)
- **WHEN** num projeto `desenho_2d` o Ollama fake devolve uma cena `video_ia`
- **THEN** a cena é gravada como `imagem`

#### Scenario: Gráfico inválido (teste automatizado)
- **WHEN** o Ollama fake devolve uma cena `grafico` com `modelo: "numero"` sem `valor`
- **THEN** a cena é gravada como `imagem`, com o `prompt_visual` que veio, e o job conclui sem erro

### Requirement: Gráfico e efeito sonoro na resposta da cena
A cena da fase 2 SHALL aceitar `grafico` (pelos modelos da spec `graficos-cena`, com textos no idioma do canal) e o par opcional `efeito_en`/`efeito_pt`, descrevendo o som só quando a cena tem um som claro. Sem efeito, os dois SHALL ser gravados nulos.

#### Scenario: Cena com gráfico e efeito (teste automatizado)
- **WHEN** o Ollama fake devolve uma cena `grafico` `cartela` com `efeito_en` "whoosh" e `efeito_pt` "zunido"
- **THEN** a listagem traz a cena com `tipo` `grafico`, o `grafico` e os dois textos do efeito; outra cena sem efeito vem com os dois nulos

### Requirement: Blocos de música na resposta do episódio
A resposta da fase 2 SHALL trazer `musica` com 2 ou 3 blocos `{ bloco, cena_inicial, clima_en, clima_pt }`, com o bloco 1 na cena 1 e `cena_inicial` crescente dentro do episódio, gravados em `episodios.musica` na mesma transação das cenas. Blocos ausentes ou fora dessa regra SHALL deixar `musica` nulo, sem erro no job.

#### Scenario: Blocos gravados (teste automatizado)
- **WHEN** o Ollama fake devolve 3 blocos com `cena_inicial` 1, 4 e 8 para um episódio de 10 cenas
- **THEN** o episódio é gravado com os 3 blocos e os climas nos dois idiomas

#### Scenario: Blocos fora da regra (teste automatizado)
- **WHEN** o Ollama fake devolve um único bloco, ou um bloco 1 com `cena_inicial` 3
- **THEN** as cenas são gravadas e o episódio fica com `musica` nulo
