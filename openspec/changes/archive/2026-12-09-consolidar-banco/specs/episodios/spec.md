## ADDED Requirements

### Requirement: Aprovação do plano de episódios
O projeto SHALL ter `plano_aprovado_em` (nulo até a aprovação). Gravar um plano novo SHALL zerar esse campo. `POST /api/projetos/:id/plano/aprovar` SHALL gravar o momento da aprovação e enfileirar só o bloco 1 do episódio 1, respondendo `202 { jobs }`. Sem plano SHALL dar 422; com job de enredo pendente ou executando, 409. Aprovar um plano já aprovado SHALL responder 200 sem criar job.

#### Scenario: Aprovar gera só o episódio 1 (teste automatizado)
- **WHEN** um plano com 3 episódios é aprovado e o Ollama fake responde
- **THEN** `plano_aprovado_em` fica preenchido, só o episódio 1 ganha cenas, e os episódios 2 e 3 ficam pendentes

#### Scenario: Plano novo pede aprovação de novo (teste automatizado)
- **WHEN** um projeto aprovado gera o plano outra vez
- **THEN** `plano_aprovado_em` volta a nulo e nenhum job de episódio é enfileirado

## REMOVED Requirements

### Requirement: Aprovação do plano
**Reason**: O texto citava migrações antigas, que deixam de existir com o esquema único `001_esquema.sql`; o comportamento continua no requisito "Aprovação do plano de episódios".
**Migration**: Nenhuma; um banco das migrações antigas é guardado ao lado e trocado por um novo (requisito "Banco antigo guardado" de `esquema-banco`).
