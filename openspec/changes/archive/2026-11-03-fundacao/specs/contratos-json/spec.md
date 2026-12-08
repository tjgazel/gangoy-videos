## ADDED Requirements

### Requirement: Validação zod dos JSON de saída de job
O sistema SHALL validar com zod `strict` o JSON de saída de job, rejeitando JSON inválido com o caminho do erro claro e aceitando JSON válido.

#### Scenario: Rejeição e aceitação (C-11, teste automatizado)
- **WHEN** um JSON de saída de job é validado contra o esquema
- **THEN** um JSON inválido é rejeitado citando o caminho do campo com erro, e um JSON válido é aceito
