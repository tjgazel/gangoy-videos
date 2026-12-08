# Spec Delta

## Purpose
Dividir a história de um projeto em episódios curtos. O modelo local planeja os episódios e gera
as cenas de cada um numa chamada separada, para caber no limite de saída.

## ADDED Requirements

### Requirement: Plano de episódios
A fase 1 do enredo SHALL devolver `episodios[]`, de 1 a 20 itens, cada um com `titulo`, `resumo` e `momentos`. Os `momentos` são de 2 a 8 frases curtas, uma por bloco de cerca de 1,5 min. O app SHALL gravar os episódios na tabela `episodios`, com `numero` de 1 a N e os momentos como blocos, e SHALL substituir os anteriores. Projeto sem linhas em `episodios` SHALL ser tratado como um episódio só, de número 1 e sem título.

#### Scenario: Plano gravado (teste automatizado)
- **WHEN** um Ollama fake devolve, na fase 1, 3 episódios com título, resumo e 4 momentos cada
- **THEN** a tabela `episodios` do projeto tem os números 1, 2 e 3, com os títulos, resumos e 4 blocos cada, e as cenas anteriores foram apagadas

#### Scenario: Plano fora do limite (teste automatizado)
- **WHEN** a fase 1 devolve 0 ou 21 episódios
- **THEN** o job termina em `erro`, com `mensagem` em pt-BR, e o projeto mantém o enredo, os episódios e as cenas anteriores

### Requirement: Prompt do plano
O prompt da fase 1 SHALL pedir episódios de cerca de `max_min_episodio` minutos (±1) e `ceil(max_min_episodio × 60 / 90)` momentos por episódio.

#### Scenario: Prompt com alvo e momentos (teste automatizado)
- **WHEN** a fase 1 roda com `max_min_episodio` 5
- **THEN** o prompt pede episódios de cerca de 5 min e 4 momentos por episódio

### Requirement: Cenas geradas por bloco em cadeia
Cada bloco de cada episódio SHALL ser gerado por um job `gerar_cenas_episodio` próprio, com `referencia` `enredo:<projeto_id>:ep_<n>_b<k>`, na fila, um depois do outro. O job:
- SHALL gravar as cenas do bloco com `episodio = n` e `ordem` contínua a partir da maior `ordem` existente;
- SHALL atualizar `num_cenas` com o total de cenas do projeto;
- ao concluir, SHALL enfileirar o bloco `k + 1`, ou o bloco 1 do episódio `n + 1` depois do último bloco.

#### Scenario: Cadeia completa (teste automatizado)
- **WHEN** a fase 1 devolve 2 episódios com 2 momentos cada e o Ollama fake devolve 3 cenas por bloco
- **THEN** ao fim da cadeia o projeto tem 12 cenas, com `ordem` de 1 a 12; as cenas de 1 a 6 têm `episodio` 1, as de 7 a 12 têm `episodio` 2, `num_cenas` vale 12 e os jobs têm as referências `ep_1_b1`, `ep_1_b2`, `ep_2_b1` e `ep_2_b2`

#### Scenario: Mais de 30 cenas no projeto (teste automatizado)
- **WHEN** a cadeia grava 3 episódios com 20 cenas cada
- **THEN** o projeto fica com `num_cenas` 60, sem erro de banco

### Requirement: Prompt do bloco
O prompt do bloco SHALL levar o resumo do episódio, o momento (ou o trecho do documento) do bloco, as últimas falas do bloco anterior e a duração alvo do bloco.

#### Scenario: Continuidade entre blocos (teste automatizado)
- **WHEN** o bloco 2 de um episódio é gerado depois do bloco 1
- **THEN** o prompt do bloco 2 contém o momento 2 e a última fala gravada no bloco 1

### Requirement: Duração do episódio com tolerância
`max_min_episodio` é a duração alvo do episódio, com tolerância de 1 min para mais ou para menos. Cada bloco SHALL ter o limite de `(max_min_episodio + 1) × 60 / blocos` segundos. Acima dele, o servidor SHALL primeiro encolher as cenas do bloco, 1 s por vez a partir da mais longa: as sem fala até 3 s e, depois, as faladas até o tempo da fala. Se mesmo assim passar, o bloco SHALL ir para a nova tentativa e, falhando de novo, terminar em `erro` sem gravar cenas, interrompendo a cadeia.

#### Scenario: Bloco longo demais (teste automatizado)
- **WHEN** o limite do bloco é 60 s e o fake devolve, duas vezes, 13 cenas faladas cuja fala já exige 6 s cada (78 s)
- **THEN** o job do bloco termina em `erro`, citando o limite, os blocos anteriores continuam gravados e nenhum job seguinte é criado

#### Scenario: Bloco encaixado (teste automatizado)
- **WHEN** o limite do bloco é 60 s e o fake devolve cenas que somam 64 s, várias sem fala
- **THEN** as cenas sem fala são encurtadas até a soma caber em 60 s e o bloco é gravado sem erro

### Requirement: Episódio curto alongado
Depois do último bloco, se a soma do episódio ficar abaixo de `(max_min_episodio − 1) × 60`, o servidor SHALL alongar as cenas do episódio, 1 s por vez a partir da mais curta, até 6 s cada ou até chegar ao mínimo. Se ainda faltar, SHALL aceitar o episódio sem erro, e a listagem mostra a duração real.

#### Scenario: Episódio curto (teste automatizado)
- **WHEN** `max_min_episodio` vale 3 e os blocos do episódio somam 100 s em 30 cenas de 3 a 4 s
- **THEN** as cenas são alongadas até a soma chegar a 120 s, e o job conclui sem erro

### Requirement: Listagem de episódios
`GET /api/projetos/:id/episodios` SHALL devolver `episodios[]` em ordem de número. Cada item SHALL ter:
- `numero` e `titulo`;
- `resumo`;
- `cenas` (quantidade);
- `duracao_s` (soma das cenas);
- `estado`: `pendente`, `andamento`, `pronto` ou `erro`, conforme o último job `enredo:<id>:ep_<n>_b<k>` do episódio;
- `motivo`, quando houver erro.

Projeto sem plano SHALL devolver um item, de número 1, com as cenas existentes.

#### Scenario: Estado por episódio (teste automatizado)
- **WHEN** o episódio 1 está gerado e o job do episódio 2 falhou
- **THEN** a listagem traz o episódio 1 `pronto`, com cenas e duração, e o episódio 2 em `erro`, com `motivo`

### Requirement: Gerar de novo a partir de um episódio
`POST /api/projetos/:id/gerar-enredo/episodio/:n` SHALL:
- apagar as cenas dos episódios de número maior ou igual a `n`;
- enfileirar o job do bloco 1 do episódio `n`;
- responder `202 { jobs: [{ id, referencia }] }`.

Episódio inexistente SHALL responder 404, e projeto sem plano de episódios SHALL responder 422.

#### Scenario: Recomeçar do episódio 2 (teste automatizado)
- **WHEN** um projeto com 3 episódios gerados recebe o pedido para o episódio 2
- **THEN** as cenas do episódio 1 continuam iguais, as dos episódios 2 e 3 são regeradas em sequência e a `ordem` continua contínua

#### Scenario: Botão no roteiro (verificação na tela)
- **WHEN** o job de um episódio falha e o usuário abre a etapa Roteiro
- **THEN** o episódio aparece com o erro e o botão "Gerar de novo a partir deste episódio", que reinicia a cadeia nele

### Requirement: Normalização e nova tentativa na fase 2
Antes de validar a resposta da fase 2, o app SHALL normalizar cada cena:
- `texto_fala` ausente vira "";
- `duracao_s` é arredondada e fica entre 3 e 6, nunca abaixo de `ceil(caracteres da fala / 15) + 1` (o tempo da fala no Kokoro, com folga).

#### Scenario: Duração ajustada (teste automatizado)
- **WHEN** o fake devolve cenas com `duracao_s` 7, 2 e 4,6, e uma fala de 80 caracteres com `duracao_s` 3
- **THEN** as cenas são gravadas com 6, 3, 5 e 6 s, sem erro

### Requirement: Fala longa dividida e nova tentativa
O prompt da fase 2 SHALL pedir falas de até 85 caracteres. Depois da normalização, o servidor SHALL dividir em cenas seguidas uma fala com mais de 85 caracteres, cortando no fim de frase, no ponto e vírgula ou na vírgula mais perto do meio (ou no espaço, se não houver nenhum). As cenas resultantes SHALL ter o mesmo falante, a mesma descrição e o mesmo prompt visual, e cada uma SHALL ter a duração recalculada.

#### Scenario: Fala longa dividida (teste automatizado)
- **WHEN** o fake devolve uma cena com uma fala de 120 caracteres em duas frases
- **THEN** são gravadas duas cenas seguidas, cada uma com uma frase, o mesmo falante e duração de pelo menos 3 s

### Requirement: Nova tentativa na fase 2
A normalização SHALL descartar campos desconhecidos de cada cena. Quando a validação falhar mesmo assim, o app SHALL pedir de novo ao modelo uma única vez, com a lista de erros no prompt. Só se a segunda resposta também falhar o job termina em `erro`.

#### Scenario: Nova tentativa corrige (teste automatizado)
- **WHEN** a primeira resposta tem uma cena sem `descricao` e a segunda está correta
- **THEN** o episódio é gravado com a segunda resposta, e o segundo prompt cita o erro
