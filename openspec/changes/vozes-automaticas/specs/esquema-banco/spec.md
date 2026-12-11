# Spec Delta

## ADDED Requirements

### Requirement: Voz da série e medidas no banco
A migração `006_vozes_da_serie.sql` SHALL acrescentar, preservando os dados existentes: em `vozes_locais`, a série dona (`projeto_id`, opcional, apagada em cascata com o projeto) e as medidas da voz (`medidas`, opcional); em `personagens`, a data da tentativa de voz automática (`voz_tentada_em`, opcional). Apagar uma série SHALL apagar as vozes dela, e as vozes sem série SHALL ficar.

#### Scenario: Banco em uso migrado (teste automatizado)
- **WHEN** a migração roda num banco com as vozes padrão, uma voz do usuário e personagens com voz
- **THEN** todas as vozes ficam sem série e sem medidas, nenhum personagem fica marcado como tentado, e os outros campos não mudam

#### Scenario: Série apagada leva as vozes dela (teste automatizado)
- **WHEN** uma série com uma voz gerada recebe `DELETE /api/projetos/:id`
- **THEN** a voz gerada não existe mais, e as vozes padrão e do usuário continuam

#### Scenario: Série inexistente recusada (teste automatizado)
- **WHEN** uma voz é gravada com `projeto_id` de uma série que não existe
- **THEN** o banco recusa a gravação
