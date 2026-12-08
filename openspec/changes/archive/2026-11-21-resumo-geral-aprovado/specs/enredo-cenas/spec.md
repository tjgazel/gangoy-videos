## MODIFIED Requirements

### Requirement: Geração do enredo enfileirada
`POST /api/projetos/:id/gerar-enredo` SHALL criar o job da fase 1, com `referencia` `enredo:<projeto_id>:final`, e responder `202 { jobs: [{ id, referencia }] }`. O corpo MAY trazer `instrucao` (texto de até 1.000 caracteres), que SHALL entrar no prompt do plano como ajuste pedido pelo usuário. O job SHALL gravar o plano e SHALL NOT enfileirar episódios. Enquanto houver job de enredo pendente ou executando, a etapa `roteiro` SHALL ficar em `andamento`; com o último job em erro, em `erro` com `motivo`. Com plano e sem aprovação, SHALL ficar `pendente` com o motivo "Revise e aprove o plano para gerar o episódio 1.". Projeto inexistente SHALL dar 404.

#### Scenario: Enfileirar o enredo (teste automatizado)
- **WHEN** `POST /api/projetos/:id/gerar-enredo` é chamado com um Ollama fake válido
- **THEN** a resposta é 202 com um job de `referencia` `enredo:<id>:final`, e, quando ele conclui, o plano está gravado e não há cenas nem jobs de episódio

#### Scenario: Pipeline acompanha o enredo (teste automatizado)
- **WHEN** o job de enredo de um projeto está executando, e depois conclui sem aprovação
- **THEN** a etapa `roteiro` fica em `andamento` e depois `pendente` com o motivo da aprovação; se o job falhar, fica em `erro` com `motivo`

#### Scenario: Ajuste pedido pelo usuário (teste automatizado)
- **WHEN** o enredo é gerado com `instrucao` "Faça episódios mais curtos"
- **THEN** o prompt do plano contém a instrução; uma `instrucao` com mais de 1.000 caracteres dá 400
