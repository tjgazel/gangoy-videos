## MODIFIED Requirements

### Requirement: Estimativa de episódios
A estimativa SHALL considerar 25 s de narração por fato marcado e `duracao_min × 60 / 25` fatos por episódio (arredondado para baixo, no mínimo 1), com `duracao_min` do formato da série. Ela SHALL devolver o número de fatos marcados, a duração total em minutos e o número de episódios (arredondado para cima).

#### Scenario: Estimativa (teste automatizado)
- **WHEN** há 30 fatos marcados e `duracao_min` 5 no formato da série
- **THEN** a estimativa traz 30 fatos, 12,5 minutos e 3 episódios (12 fatos por episódio)
