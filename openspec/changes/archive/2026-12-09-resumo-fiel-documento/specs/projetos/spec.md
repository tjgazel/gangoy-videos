## ADDED Requirements

### Requirement: Modo do documento
O projeto SHALL ter `modo_documento` (`"integral"` | `"resumo"` | `"inspiracao"`) e `nivel_resumo` (`"essencial"` | `"equilibrado"` | `"detalhado"`), aceitos na criação e no PUT. Na criação, o padrão de `modo_documento` SHALL ser `"resumo"` e o de `nivel_resumo` SHALL ser `"equilibrado"`. Um PUT sem o campo SHALL manter o valor atual, e um valor fora da lista SHALL dar 400 citando o campo.

#### Scenario: Padrões na criação (teste automatizado)
- **WHEN** um projeto é criado sem `modo_documento` nem `nivel_resumo`
- **THEN** ele nasce com `modo_documento` `"resumo"` e `nivel_resumo` `"equilibrado"`, e um PUT seguinte sem os campos mantém esses valores

#### Scenario: Valor inválido (teste automatizado)
- **WHEN** um PUT manda `modo_documento: "livre"` ou `nivel_resumo: "medio"`
- **THEN** a resposta é 400 no formato de erro padrão, citando o campo

#### Scenario: Escolha do modo na tela (verificação na tela)
- **WHEN** o usuário envia um PDF no wizard do projeto novo
- **THEN** o modo aparece com as opções Integral, Resumo fiel e Inspiração, com Resumo fiel marcado, e o nível de resumo aparece só com o Resumo fiel

### Requirement: Migração do modo
A migration SHALL gravar `"integral"` nos projetos que tinham `seguir_documento` ligado e `"inspiracao"` nos que o tinham desligado.

#### Scenario: Projetos antigos mantêm o comportamento (teste automatizado)
- **WHEN** a migration roda num banco com um projeto com `seguir_documento` 1 e outro com 0
- **THEN** o primeiro fica com `modo_documento` `"integral"` e o segundo com `"inspiracao"`

## REMOVED Requirements

### Requirement: Seguir o documento
**Reason**: o booleano não comporta o modo novo de resumo fiel; foi substituído por `modo_documento`.
**Migration**: `seguir_documento` ligado vira `modo_documento: "integral"`, e desligado vira `"inspiracao"` (requisito "Modo do documento"). A API deixa de aceitar e de devolver `seguir_documento`.
