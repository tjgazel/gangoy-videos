## MODIFIED Requirements

### Requirement: Geração de enredo via Ollama
O módulo de enredo SHALL montar o prompt em pt-BR, chamar o Ollama (injetável) e validar a resposta com o contrato de enredo antes de gravar. O prompt SHALL deixar o modelo decidir o número de cenas, até o teto de segurança, e SHALL listar os personagens já cadastrados no projeto. Cada cena do contrato SHALL ter `texto_fala` (string; vazia quando a cena é só visual), `falante` (string não vazia: "narrador" ou o nome de um personagem, existente ou novo) e `duracao_s` (inteiro de 3 a 6). Em resposta válida, o sistema SHALL, numa única transação: salvar o `enredo` no projeto, substituir as cenas anteriores, atualizar `num_cenas` com o total de cenas gravadas e sincronizar o cast. Em resposta inválida, SHALL registrar o job como `erro`, com `mensagem` em pt-BR e `sugestao`, sem alterar as cenas nem os personagens existentes.

#### Scenario: Resposta válida (F1 C-4, teste automatizado)
- **WHEN** um Ollama fake devolve JSON válido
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
- **WHEN** um Ollama fake devolve JSON inválido, como uma cena sem `descricao` ou com `duracao_s: 7`
- **THEN** o job termina em `erro` com `mensagem` em pt-BR e `sugestao`, e as cenas anteriores continuam gravadas

#### Scenario: Regeneração (F1 DT-5, teste automatizado)
- **WHEN** o enredo de um projeto é gerado de novo
- **THEN** as cenas anteriores são substituídas, sem histórico

## ADDED Requirements

### Requirement: Número de cenas decidido pelo modelo
O número de cenas SHALL ser decidido pelo modelo a partir da história, limitado a um teto de segurança configurável (chave `enredo_max_cenas` da configuração, padrão 30, de 1 a 120). As cenas SHALL ser gravadas com `ordem` de 1 a N, na ordem em que vierem na resposta. Uma resposta com mais cenas que o teto SHALL ser rejeitada com `mensagem` em pt-BR citando o teto.

#### Scenario: Número de cenas variável (teste automatizado)
- **WHEN** um Ollama fake devolve 7 cenas para um projeto criado com `num_cenas` 5
- **THEN** o projeto passa a ter 7 cenas, com ordem de 1 a 7, e `num_cenas` igual a 7

#### Scenario: Teto de segurança (teste automatizado)
- **WHEN** a configuração `enredo_max_cenas` vale 4 e o Ollama fake devolve 5 cenas
- **THEN** o job termina em `erro` citando o teto de 4 cenas, e as cenas anteriores são mantidas

### Requirement: Duração por cena
Cada cena SHALL carregar `duracao_s` (inteiro de 3 a 6, padrão 5), decidida pelo modelo, e a renderização SHALL usar a duração da cena no lugar de `duracao_cena_s` do projeto, salvo quando o pedido de render informar a duração explicitamente.

#### Scenario: Duração gravada (teste automatizado)
- **WHEN** um Ollama fake devolve uma cena com `duracao_s: 4`
- **THEN** a listagem `GET /api/projetos/:id/cenas` traz essa cena com `duracao_s: 4`

#### Scenario: Render usa a duração da cena (teste automatizado)
- **WHEN** uma cena com `duracao_s: 3` é renderizada sem duração no pedido, num projeto com `duracao_cena_s: 5`
- **THEN** o vídeo da cena é pedido com 3 s

#### Scenario: Duração visível na etapa Cenas (verificação na tela)
- **WHEN** o usuário abre a etapa Cenas de um projeto com enredo gerado
- **THEN** cada cena mostra a sua duração em segundos

### Requirement: Geração do enredo enfileirada
`POST /api/projetos/:id/gerar-enredo` SHALL criar um job de enredo executado pelo executor de jobs e responder `202 { jobs: [{ id, referencia }] }`, com `referencia` igual a `enredo:<projeto_id>:final`. Enquanto esse job estiver pendente ou executando, a etapa `roteiro` do pipeline SHALL ficar em `andamento`; se o último job de enredo terminar em erro, a etapa SHALL ficar em `erro` com o `motivo`. Projeto inexistente SHALL responder 404.

#### Scenario: Enfileirar o enredo (teste automatizado)
- **WHEN** `POST /api/projetos/:id/gerar-enredo` é chamado com um Ollama fake válido
- **THEN** a resposta é 202 com um job de `referencia` `enredo:<id>:final`, e, quando o job conclui, as cenas estão gravadas

#### Scenario: Pipeline acompanha o enredo (teste automatizado)
- **WHEN** o job de enredo de um projeto está executando
- **THEN** `GET /api/projetos/:id/pipeline` devolve a etapa `roteiro` em `andamento`; se o job falhar, devolve a etapa em `erro` com `motivo`
