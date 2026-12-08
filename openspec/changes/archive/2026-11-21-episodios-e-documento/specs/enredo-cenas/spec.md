# Spec Delta

## MODIFIED Requirements

### Requirement: Geração de enredo via Ollama
O módulo de enredo SHALL montar os prompts em pt-BR, chamar o Ollama (injetável) e validar cada resposta com o contrato da fase antes de gravar. A geração SHALL ter duas fases:
- **Fase 1:** devolve `enredo`, `personagens[]` e `episodios[]`. Em resposta válida, o sistema SHALL, numa única transação: salvar o `enredo`, substituir os episódios, apagar as cenas anteriores, zerar `num_cenas` e sincronizar o cast.
- **Fase 2, uma por episódio:** devolve `cenas[]` e SHALL listar os personagens já cadastrados no projeto. Cada cena do contrato SHALL ter `texto_fala` (string; vazia quando a cena é só visual), `falante` (string não vazia: "narrador" ou o nome de um personagem, existente ou novo) e `duracao_s` (inteiro de 3 a 6). Em resposta válida, o sistema SHALL, numa única transação: gravar as cenas do episódio, atualizar `num_cenas` com o total de cenas do projeto e criar os falantes novos.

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

### Requirement: Número de cenas decidido pelo modelo
O número de cenas de cada bloco de episódio SHALL ser decidido pelo modelo a partir da história, limitado a um teto de segurança por bloco, configurável pela chave `enredo_max_cenas` (padrão 30, de 1 a 120). O total do projeto SHALL ser a soma dos episódios, sem teto próprio. As cenas SHALL ser gravadas com `ordem` contínua, na ordem dos episódios e, dentro de cada um, na ordem da resposta. Uma resposta com mais cenas que o teto SHALL ser rejeitada com `mensagem` em pt-BR citando o teto.

#### Scenario: Número de cenas variável (teste automatizado)
- **WHEN** um Ollama fake devolve 7 cenas para o único episódio de um projeto criado com `num_cenas` 5
- **THEN** o projeto passa a ter 7 cenas, com ordem de 1 a 7, e `num_cenas` igual a 7

#### Scenario: Teto de segurança (teste automatizado)
- **WHEN** a configuração `enredo_max_cenas` vale 4 e o Ollama fake devolve 5 cenas para um bloco, duas vezes
- **THEN** o job do bloco termina em `erro` citando o teto de 4 cenas, e as cenas dos episódios anteriores são mantidas

### Requirement: Geração do enredo enfileirada
`POST /api/projetos/:id/gerar-enredo` SHALL criar o job da fase 1, executado pelo executor de jobs, e responder `202 { jobs: [{ id, referencia }] }`, com `referencia` igual a `enredo:<projeto_id>:final`. Os jobs dos blocos de cada episódio SHALL usar `enredo:<projeto_id>:ep_<n>_b<k>`. Enquanto qualquer job de enredo do projeto estiver pendente ou executando, a etapa `roteiro` do pipeline SHALL ficar em `andamento`. Se o último job de enredo terminar em erro, a etapa SHALL ficar em `erro`, com o `motivo` citando o episódio quando houver um. Projeto inexistente SHALL responder 404.

#### Scenario: Enfileirar o enredo (teste automatizado)
- **WHEN** `POST /api/projetos/:id/gerar-enredo` é chamado com um Ollama fake válido
- **THEN** a resposta é 202 com um job de `referencia` `enredo:<id>:final`, e, quando a cadeia de episódios conclui, as cenas estão gravadas

#### Scenario: Pipeline acompanha o enredo (teste automatizado)
- **WHEN** o job de enredo de um projeto está executando
- **THEN** `GET /api/projetos/:id/pipeline` devolve a etapa `roteiro` em `andamento`; se o job falhar, devolve a etapa em `erro` com `motivo`
