# Spec Delta

## MODIFIED Requirements

### Requirement: Modo de vídeo por projeto
O contrato de projeto SHALL incluir `modo_video` (`"ken_burns"` | `"movimento"`, default
`"ken_burns"`), `modelo_movimento` (`"ltx"` | `"wan"`, default `"ltx"`) e `fallback_ken_burns`
(booleano, default `true`). Projetos criados antes dos campos SHALL ler os defaults. Valor fora
da lista SHALL ser rejeitado citando o campo.

#### Scenario: Default e persistência (teste automatizado)
- **WHEN** um projeto é criado sem os campos e depois atualizado com `modo_video: "movimento"`,
  `modelo_movimento: "wan"` e `fallback_ken_burns: false`
- **THEN** a primeira leitura devolve `"ken_burns"`, `"ltx"` e `true`, e a segunda devolve os
  valores atualizados

#### Scenario: Valor inválido (teste automatizado)
- **WHEN** um projeto é atualizado com `modo_video: "slideshow"` ou `modelo_movimento: "sora"`
- **THEN** a resposta é 400 citando o campo inválido

#### Scenario: Migração de projeto existente (teste automatizado)
- **WHEN** as migrations `011` e `014` rodam num banco com projetos já gravados
- **THEN** todos ficam com `modo_video = "ken_burns"`, `modelo_movimento = "ltx"` e
  `fallback_ken_burns = 1`, e rodar a migração de novo não falha
