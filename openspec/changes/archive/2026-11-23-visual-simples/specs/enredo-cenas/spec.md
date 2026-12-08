# Spec Delta

## MODIFIED Requirements

### Requirement: Geração de enredo via Ollama
O módulo de enredo SHALL montar os prompts em pt-BR, chamar o Ollama (injetável) e validar cada resposta com o contrato da fase antes de gravar. A geração SHALL ter duas fases:
- **Fase 1:** devolve `enredo`, `personagens[]` e `episodios[]`. Em resposta válida, o sistema SHALL, numa única transação: salvar o `enredo`, substituir os episódios, apagar as cenas anteriores, zerar `num_cenas` e sincronizar o cast.
- **Fase 2, uma por episódio:** devolve `cenas[]` e SHALL listar os personagens já cadastrados no projeto. Cada cena do contrato SHALL ter `texto_fala` (string; vazia quando a cena é só visual), `falante` (string não vazia: "narrador" ou o nome de um personagem, existente ou novo) e `duracao_s` (inteiro dentro da faixa do projeto: 3 a 6 com movimento por IA, 3 a 12 com movimento suave). Em resposta válida, o sistema SHALL, numa única transação: gravar as cenas do episódio, atualizar `num_cenas` com o total de cenas do projeto e criar os falantes novos.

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
Cada cena SHALL carregar `duracao_s` (inteiro dentro da faixa do projeto, padrão 5), decidida pelo modelo; o prompt do bloco SHALL pedir a faixa do projeto (4 a 12 s com movimento suave, 3 a 6 s com movimento por IA), e a renderização SHALL usar a duração da cena no lugar de `duracao_cena_s` do projeto, salvo quando o pedido de render informar a duração explicitamente.

#### Scenario: Duração gravada (teste automatizado)
- **WHEN** um Ollama fake devolve uma cena com `duracao_s: 4`
- **THEN** a listagem `GET /api/projetos/:id/cenas` traz essa cena com `duracao_s: 4`

#### Scenario: Render usa a duração da cena (teste automatizado)
- **WHEN** uma cena com `duracao_s: 3` é renderizada sem duração no pedido, num projeto com `duracao_cena_s: 5`
- **THEN** o vídeo da cena é pedido com 3 s

#### Scenario: Duração visível na etapa Cenas (verificação na tela)
- **WHEN** o usuário abre a tela de um episódio com cenas geradas
- **THEN** cada card de cena mostra a sua duração em segundos

#### Scenario: Cena longa com movimento suave (teste automatizado)
- **WHEN** num projeto em `ken_burns` o Ollama fake devolve uma cena com `duracao_s: 10`
- **THEN** a cena é gravada com 10 s; num projeto em `movimento`, a mesma resposta é recusada e pedida de novo
