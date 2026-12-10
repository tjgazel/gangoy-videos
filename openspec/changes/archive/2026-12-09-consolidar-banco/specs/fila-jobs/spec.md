## ADDED Requirements

### Requirement: Término do job registrado
O job SHALL ter `finalizado_em`, gravado pelo relógio do servidor quando passa a `concluido`, `erro` ou `interrompido`, e nulo enquanto está `pendente` ou `executando`. Retomar SHALL limpar o campo.

#### Scenario: Término gravado e limpo (teste automatizado)
- **WHEN** com um relógio falso em T, um job conclui; outro falha e depois é retomado
- **THEN** o primeiro tem `finalizado_em` T, e o segundo tem `finalizado_em` T após a falha e nulo após a retomada

## REMOVED Requirements

### Requirement: Momento de término do job
**Reason**: O texto citava migrações antigas, que deixam de existir com o esquema único `001_esquema.sql`; o comportamento continua no requisito "Término do job registrado".
**Migration**: Nenhuma; um banco das migrações antigas é guardado ao lado e trocado por um novo (requisito "Banco antigo guardado" de `esquema-banco`).
