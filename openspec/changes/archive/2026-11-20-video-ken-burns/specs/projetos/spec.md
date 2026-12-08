# Spec Delta

## ADDED Requirements

### Requirement: Modo de vídeo por projeto
O contrato de projeto SHALL incluir `modo_video` (`"ken_burns"` | `"movimento"`, default
`"ken_burns"`). Projetos criados antes do campo SHALL ler `"ken_burns"`. Valor fora da lista
SHALL ser rejeitado citando o campo.

#### Scenario: Default e persistência (teste automatizado)
- **WHEN** um projeto é criado sem `modo_video` e depois atualizado com `modo_video: "movimento"`
- **THEN** a primeira leitura devolve `"ken_burns"` e a segunda devolve `"movimento"`

#### Scenario: Valor inválido (teste automatizado)
- **WHEN** um projeto é atualizado com `modo_video: "slideshow"`
- **THEN** a resposta é 400 citando `modo_video`

#### Scenario: Migração de projeto existente (teste automatizado)
- **WHEN** a migration `011` roda num banco com projetos já gravados
- **THEN** todos ficam com `modo_video = "ken_burns"` e rodar a migração de novo não falha
