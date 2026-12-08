# Spec Delta

## Purpose
Expõe o gênero das vozes para a atribuição condizente a personagens.

## ADDED Requirements

### Requirement: Gênero da voz
Cada voz do banco SHALL ter um gênero (`masculino` | `feminino`) derivado do
identificador (2º caractere `f`/`m`), de modo que a resolução de personagem novo possa
escolher uma voz condizente ao gênero.

#### Scenario: Gênero derivado do id (F5, teste automatizado)
- **WHEN** o banco lista as vozes
- **THEN** cada voz traz o gênero derivado do id (`pf_dora` → feminino, `pm_alex` → masculino)
