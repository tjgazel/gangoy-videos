# episodios Specification

## Purpose
Dividir a história de um projeto em episódios curtos. O modelo local planeja os episódios e gera
as cenas de cada um numa chamada separada, para caber no limite de saída.

## Requirements

### Requirement: Plano de episódios
Sem documento, a fase 1 SHALL devolver `episodios[]`, de 1 a 20 itens, cada um com `titulo`, `resumo` e `momentos` (2 a 8 frases curtas, uma por bloco de cerca de 1,5 min). Com documento, o número de episódios SHALL ser o número de partes do recorte, até 300. O app SHALL gravar os episódios na tabela `episodios`, com `numero` de 1 a N, e SHALL substituir os anteriores. Projeto sem linhas em `episodios` SHALL ser tratado como um episódio só, de número 1 e sem título.

#### Scenario: Plano gravado (teste automatizado)
- **WHEN** um Ollama fake devolve, na fase 1, 3 episódios com título, resumo e 4 momentos cada
- **THEN** a tabela `episodios` do projeto tem os números 1, 2 e 3, com os títulos, resumos e 4 blocos cada, e as cenas anteriores foram apagadas

#### Scenario: Plano fora do limite (teste automatizado)
- **WHEN** sem documento, a fase 1 devolve 0 ou 21 episódios
- **THEN** o job termina em `erro`, com `mensagem` em pt-BR, e o projeto mantém o enredo, os episódios e as cenas anteriores

#### Scenario: Documento com mais de 20 episódios (teste automatizado)
- **WHEN** um recorte é dividido em 25 partes e o Ollama fake responde a todos os lotes
- **THEN** o projeto fica com 25 episódios, sem erro

### Requirement: Prompt do plano
O prompt da fase 1 SHALL pedir episódios de cerca de `duracao_min` minutos (±1), a duração da forma no formato da série, e `ceil(duracao_min × 60 / 90)` momentos por episódio.

#### Scenario: Prompt com alvo e momentos (teste automatizado)
- **WHEN** a fase 1 roda numa série com `duracao_min` 5 no formato
- **THEN** o prompt pede episódios de cerca de 5 min e 4 momentos por episódio

### Requirement: Cenas geradas por bloco em cadeia
Cada bloco de um episódio SHALL ser gerado por um job `gerar_cenas_episodio` próprio, com `referencia` `enredo:<projeto_id>:ep_<n>_b<k>`, na fila. O job SHALL gravar as cenas do bloco com `episodio = n` e `ordem` contínua a partir da maior `ordem` existente, SHALL atualizar `num_cenas` com o total de cenas do projeto e, ao concluir, SHALL enfileirar o bloco `k + 1` do mesmo episódio. Depois do último bloco, SHALL NOT enfileirar o episódio seguinte.

#### Scenario: Cadeia completa (teste automatizado)
- **WHEN** um plano aprovado tem 2 episódios com 2 momentos cada, o episódio 1 é gerado e o Ollama fake devolve 3 cenas por bloco
- **THEN** o projeto tem 6 cenas, todas do episódio 1, com `ordem` de 1 a 6; os jobs têm as referências `ep_1_b1` e `ep_1_b2`, e não há job do episódio 2

#### Scenario: Mais de 30 cenas no projeto (teste automatizado)
- **WHEN** três episódios aprovados são gerados um depois do outro, com 20 cenas cada
- **THEN** o projeto fica com `num_cenas` 60, sem erro de banco

### Requirement: Prompt do bloco
O prompt do bloco SHALL levar o resumo do episódio, a lista dos momentos (ou trechos) do episódio com o do bloco marcado, a descrição curta de todas as cenas já escritas no episódio (no bloco 1, as últimas falas do episódio anterior), a duração alvo e, sob "Memória da história", a memória dos episódios concluídos. SHALL pedir que não repita acontecimentos já escritos nem conte os momentos seguintes. Acima de 8.000 caracteres, as memórias mais antigas SHALL ser cortadas primeiro.

#### Scenario: Continuidade entre blocos (teste automatizado)
- **WHEN** o bloco 2 de um episódio é gerado depois do bloco 1
- **THEN** o prompt do bloco 2 contém o momento 2 e a última fala gravada no bloco 1

#### Scenario: Memória dos episódios anteriores (teste automatizado)
- **WHEN** os episódios 1 e 2 estão concluídos com memória e o episódio 3 é gerado
- **THEN** o prompt do bloco 1 do episódio 3 contém as duas memórias, a do 1 antes da do 2

#### Scenario: Memória longa cortada (teste automatizado)
- **WHEN** as memórias concluídas somam 12.000 caracteres
- **THEN** o trecho de memória do prompt tem no máximo 8.000 caracteres, e a memória do episódio anterior está inteira

#### Scenario: Momentos e cenas já escritas (teste automatizado)
- **WHEN** o episódio tem os momentos "caminha na praia", "encontra o ovo" e "esconde o ovo", e o bloco 2 é gerado depois de o bloco 1 gravar 5 cenas
- **THEN** o prompt do bloco 2 lista os três momentos com o segundo marcado como atual, traz a descrição das 5 cenas do bloco 1 e pede para não repetir esses acontecimentos nem contar "esconde o ovo"

#### Scenario: Cenas escritas longas cortadas (teste automatizado)
- **WHEN** as cenas já escritas do episódio somam mais de 6.000 caracteres de descrição
- **THEN** o prompt leva as mais recentes até 6.000 caracteres, e a última cena escrita está inteira

#### Scenario: Episódio sem repetição (verificação na tela)
- **WHEN** o episódio 1 de "As aventuras de Léo e o Dragão" é gerado de novo
- **THEN** o achado do ovo acontece uma vez só, e cada momento aparece na ordem do plano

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

### Requirement: Listagem de episódios
`GET /api/projetos/:id/episodios` SHALL devolver `episodios[]` em ordem de número e `plano_aprovado` (booleano). Cada item SHALL ter `numero`, `titulo`, `resumo`, `momentos` (lista; vazia com documento), `cenas`, `duracao_s`, `estado` (`pendente`, `andamento`, `pronto` ou `erro`, pelo último job `enredo:<id>:ep_<n>_b<k>` do episódio), `motivo` quando houver erro, `paginas`, `frases_faltando`, `concluido` (booleano), `memoria` (texto ou nulo) e `final` (`{ existe, desatualizado }` do vídeo final do episódio). Projeto sem plano SHALL devolver um item, de número 1, com as cenas existentes.

#### Scenario: Estado por episódio (teste automatizado)
- **WHEN** o episódio 1 está gerado e o job do episódio 2 falhou
- **THEN** a listagem traz o episódio 1 `pronto`, com cenas e duração, e o episódio 2 em `erro`, com `motivo`

#### Scenario: Páginas do episódio (teste automatizado)
- **WHEN** um projeto com um PDF de rótulos "i", "ii", "1", "2"… tem o episódio 2 vindo das posições 19 a 25
- **THEN** a listagem traz o episódio 2 com `paginas` "17–23"; e num episódio de uma página só, `paginas` é só o número

#### Scenario: Plano e momentos na listagem (teste automatizado)
- **WHEN** um projeto sem documento tem um plano não aprovado com 2 episódios de 3 momentos
- **THEN** a listagem traz `plano_aprovado` false e cada episódio com os 3 momentos

#### Scenario: Conclusão e vídeo final na listagem (teste automatizado)
- **WHEN** o episódio 1 está concluído com memória e o episódio 2 tem vídeo final mais velho que um áudio
- **THEN** a listagem traz o 1 com `concluido` true e a memória, e o 2 com `final.existe` true e `final.desatualizado` true

### Requirement: Gerar de novo a partir de um episódio
`POST /api/projetos/:id/gerar-enredo/episodio/:n` SHALL apagar as cenas dos episódios de número maior ou igual a `n`, desfazer a conclusão e apagar a memória desses episódios, enfileirar só o bloco 1 do episódio `n` e responder `202 { jobs: [{ id, referencia }] }`. Os episódios depois de `n` SHALL ficar pendentes, sem regeração automática. Projeto sem plano SHALL dar 422; plano não aprovado, 409; episódio inexistente, 404; com `n > 1`, episódio cujo anterior não está concluído, 409 com mensagem em pt-BR; e episódio `n` sem pacote aprovado, 409 com mensagem em pt-BR que aponta o pacote, sem apagar cena nenhuma. Os pacotes dos episódios SHALL NOT ser apagados por este pedido.

#### Scenario: Recomeçar do episódio 2 (teste automatizado)
- **WHEN** um projeto com 3 episódios gerados, o 1 e o 2 concluídos e o pacote do 2 aprovado, recebe o pedido para o episódio 2
- **THEN** as cenas e a conclusão do episódio 1 continuam iguais, o episódio 2 é regerado com `ordem` contínua depois do episódio 1 e deixa de estar concluído, o episódio 3 fica sem cenas e sem job, e os pacotes dos três continuam

#### Scenario: Episódio fora da ordem (teste automatizado)
- **WHEN** num plano aprovado o episódio 1 tem cenas mas não está concluído, e o cliente pede o episódio 2
- **THEN** a resposta é 409 com mensagem citando a conclusão do episódio 1, e nenhum job é criado

#### Scenario: Plano não aprovado (teste automatizado)
- **WHEN** um projeto com plano ainda não aprovado recebe o pedido para o episódio 1
- **THEN** a resposta é 409 com mensagem em pt-BR, e nenhum job é criado

#### Scenario: Sem pacote aprovado (teste automatizado)
- **WHEN** o episódio 1, com cenas e com o pacote em rascunho, recebe o pedido
- **THEN** a resposta é 409 com mensagem citando o pacote, as cenas continuam e nenhum job é criado

#### Scenario: Botão no roteiro (verificação na tela)
- **WHEN** o episódio 1 está concluído e o usuário abre a etapa Roteiro
- **THEN** o episódio 1 tem "Gerar de novo este episódio" e o episódio 2 tem "Gerar este episódio", que gera só ele

### Requirement: Normalização e nova tentativa na fase 2
Antes de validar a resposta da fase 2, o app SHALL normalizar cada cena:
- `texto_fala` ausente vira "";
- `duracao_s` é arredondada e fica na faixa do modo de vídeo da série (`ken_burns` de 3 a 12 s; `movimento` de 3 a 6 s, porque o vídeo IA não passa de 6 s), nunca abaixo de `ceil(palavras da fala × 60 / ppm) + 1` (o tempo da fala no ritmo do formato da série, com folga).

#### Scenario: Duração ajustada (teste automatizado)
- **WHEN** numa série em `ken_burns` com `ppm` 150 o fake devolve cenas com `duracao_s` 7, 2 e 4,6, e uma fala de 12 palavras com `duracao_s` 3
- **THEN** as cenas são gravadas com 7, 3, 5 e 6 s, sem erro

### Requirement: Fala longa dividida e nova tentativa
O prompt da fase 2 SHALL pedir falas de até `round(ppm / 60 × duracao_s)` palavras, com o `ppm` do formato da série. Depois da normalização, o servidor SHALL dividir em cenas seguidas uma fala com mais palavras que `round(ppm / 60 × d)`, sendo `d` a maior duração da faixa do projeto, cortando no fim de frase, no ponto e vírgula ou na vírgula mais perto do meio (ou no espaço, se não houver nenhum). As cenas resultantes SHALL ter o mesmo falante, a mesma descrição e o mesmo prompt visual, e cada uma SHALL ter a duração recalculada.

#### Scenario: Fala longa dividida (teste automatizado)
- **WHEN** numa série com `ppm` 150 em movimento por IA (máximo de 15 palavras), o fake devolve uma cena com uma fala de 24 palavras em duas frases
- **THEN** são gravadas duas cenas seguidas, cada uma com uma frase, o mesmo falante e duração de pelo menos 3 s

### Requirement: Nova tentativa na fase 2
A normalização SHALL descartar campos desconhecidos de cada cena. Quando a validação falhar mesmo assim, o app SHALL pedir de novo ao modelo uma única vez, com a lista de erros no prompt. Só se a segunda resposta também falhar o job termina em `erro`.

#### Scenario: Nova tentativa corrige (teste automatizado)
- **WHEN** a primeira resposta tem uma cena sem `descricao` e a segunda está correta
- **THEN** o episódio é gravado com a segunda resposta, e o segundo prompt cita o erro

### Requirement: Edição do plano
`PUT /api/projetos/:id/plano` SHALL aceitar `enredo` e `episodios[]` (`numero`, `titulo`, `resumo` e, sem documento, `momentos` de 1 a 8). Título e resumo SHALL ter pelo menos 1 caractere. Sem documento, a lista SHALL poder ganhar ou perder episódios (renumerados de 1 a N, até 20) desde que os episódios com cenas fiquem com o mesmo número e na mesma posição; com documento, os números SHALL ser os mesmos de antes. Mudar a lista fora dessas regras SHALL dar 409. Dados inválidos SHALL dar 400. As cenas SHALL ficar intactas.

#### Scenario: Editar e retomar depois (teste automatizado)
- **WHEN** o cliente salva um enredo novo e o título do episódio 2, e depois lê a listagem
- **THEN** a listagem traz o título novo, o enredo do projeto é o novo, e nada mais mudou

#### Scenario: Acrescentar e remover episódio (teste automatizado)
- **WHEN** num plano sem documento e não aprovado de 3 episódios, o cliente salva 4 episódios e depois 2
- **THEN** a tabela de episódios fica com 4 e depois com 2 itens, numerados a partir de 1, com os blocos tirados dos momentos

#### Scenario: Lista fixa com documento (teste automatizado)
- **WHEN** num projeto com documento o cliente salva um episódio a mais
- **THEN** a resposta é 409 com mensagem em pt-BR, e o plano continua como estava

#### Scenario: Acrescentar depois do último gerado (teste automatizado)
- **WHEN** num plano aprovado sem documento o episódio 1 tem cenas e o cliente salva 4 episódios no lugar de 3
- **THEN** a tabela fica com 4 episódios, o episódio 1 e suas cenas não mudam

#### Scenario: Remover episódio com cenas (teste automatizado)
- **WHEN** o cliente salva uma lista sem o episódio 1, que tem cenas
- **THEN** a resposta é 409, e o plano continua como estava

### Requirement: Conclusão do episódio
`POST /api/projetos/:id/episodios/:n/concluir` SHALL gravar `concluido_em` e enfileirar o job de memória do episódio, respondendo 202 com o job. SHALL dar 409, com mensagem em pt-BR, quando o vídeo final do episódio não existe ou está desatualizado, e quando o episódio anterior não está concluído. `DELETE` na mesma rota SHALL reabrir o episódio (apaga `concluido_em`, mantém a memória) e SHALL dar 409 quando o episódio seguinte já tem cenas.

#### Scenario: Concluir com o vídeo em dia (teste automatizado)
- **WHEN** o episódio 1 tem `video_final_ep1.mp4` mais novo que a mídia das cenas e o cliente conclui
- **THEN** a resposta é 202, a listagem traz o 1 concluído e há um job `memoria_episodio` para ele

#### Scenario: Sem vídeo final (teste automatizado)
- **WHEN** o episódio 1 não tem vídeo final, ou ele está desatualizado
- **THEN** a resposta é 409 pedindo para exportar o vídeo do episódio, e nada muda

#### Scenario: Reabrir com o seguinte gerado (teste automatizado)
- **WHEN** o episódio 2 já tem cenas e o cliente reabre o episódio 1
- **THEN** a resposta é 409, e o episódio 1 continua concluído

### Requirement: Memória do episódio
O job `memoria_episodio` (referência `memoria:<id>:ep_<n>`) SHALL mandar ao modelo o resumo do episódio, as memórias anteriores e as cenas do episódio (falante, fala e descrição) e gravar em `episodios.memoria` o texto devolvido, de até 2.000 caracteres, com o que aconteceu, o estado dos personagens e o que ficou em aberto. `PATCH /api/projetos/:id/episodios/:n` com `{ memoria }` (até 2.000 caracteres) SHALL gravar a memória editada pelo usuário.

#### Scenario: Memória gerada (teste automatizado)
- **WHEN** o episódio 1 é concluído e o Ollama fake devolve a memória
- **THEN** `episodios.memoria` do episódio 1 tem o texto, e o prompt enviado contém as falas do episódio

#### Scenario: Memória editada (teste automatizado)
- **WHEN** o cliente envia uma memória nova para o episódio 1
- **THEN** a listagem traz o texto novo; com 2.001 caracteres a resposta é 400

### Requirement: Replanejar os próximos episódios
`POST /api/projetos/:id/plano/replanejar` com `instrucao` opcional (até 1.000 caracteres) SHALL enfileirar o job `replanejar_plano` (referência `enredo:<id>:replanejar`) e responder 202. O job SHALL mandar ao modelo o enredo, as memórias dos concluídos e o plano restante, e SHALL trocar só os episódios sem cenas pela lista devolvida (1 a 20, com título, resumo e momentos), numerados depois do último com cenas. Com documento, sem aprovação ou com episódio gerado não concluído, SHALL dar 409.

#### Scenario: Novela com mais episódios (teste automatizado)
- **WHEN** num plano de 3 episódios sem documento o 1 está concluído e o Ollama fake devolve 4 episódios novos
- **THEN** o projeto fica com 5 episódios: o 1 igual, com cenas e conclusão, e os episódios 2 a 5 com o plano novo

#### Scenario: Instrução e memória no prompt (teste automatizado)
- **WHEN** o replanejamento é pedido com "a Lia deve ir embora da ilha"
- **THEN** o prompt contém a instrução e a memória do episódio 1

#### Scenario: Projeto com documento (teste automatizado)
- **WHEN** um projeto com documento pede o replanejamento
- **THEN** a resposta é 409, e nenhum job é criado

### Requirement: Aprovação do plano de episódios
O projeto SHALL ter `plano_aprovado_em` (nulo até a aprovação). Gravar um plano novo SHALL zerar esse campo. `POST /api/projetos/:id/plano/aprovar` SHALL gravar o momento da aprovação e enfileirar só a geração do pacote do episódio 1 (job `gerar_pacote`), respondendo `202 { jobs }`; nenhuma cena SHALL ser escrita antes de o pacote do episódio ser aprovado. Sem plano SHALL dar 422; com job de enredo pendente ou executando, 409. Aprovar um plano já aprovado SHALL responder 200 sem criar job.

#### Scenario: Aprovar gera só o episódio 1 (teste automatizado)
- **WHEN** um plano com 3 episódios é aprovado e o Ollama fake responde
- **THEN** `plano_aprovado_em` fica preenchido, o episódio 1 ganha um pacote em rascunho, nenhum episódio ganha cenas e os episódios 2 e 3 ficam sem pacote

#### Scenario: Plano novo pede aprovação de novo (teste automatizado)
- **WHEN** um projeto aprovado gera o plano outra vez
- **THEN** `plano_aprovado_em` volta a nulo e nenhum job de episódio é enfileirado
