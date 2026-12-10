## REMOVED Requirements

### Requirement: Recomeço do banco
**Reason**: A migração 041 deixa de existir; o esquema nasce de `001_esquema.sql`.
**Migration**: Um banco das migrações antigas é guardado ao lado e trocado por um novo (requisito "Banco antigo guardado" de `esquema-banco`).
