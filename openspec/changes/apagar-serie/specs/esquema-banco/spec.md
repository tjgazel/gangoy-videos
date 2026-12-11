## ADDED Requirements

### Requirement: Voz da série sem dono no banco
A `006_vozes_da_serie.sql` SHALL acrescentar, preservando os dados: `vozes_locais.projeto_id` (série dona, opcional), `vozes_locais.medidas` (opcional) e `personagens.voz_tentada_em` (opcional). A `007_vozes_sem_dono.sql` SHALL reconstruir `vozes_locais` sem mudar colunas, valores nem restrições, com a chave `projeto_id` em `ON DELETE SET NULL`. Apagar uma série SHALL deixar as vozes dela sem série, sem apagar nenhuma voz.

#### Scenario: Banco em uso migrado (teste automatizado)
- **WHEN** a migração roda num banco com as vozes padrão, uma voz do usuário e personagens com voz
- **THEN** todas as vozes ficam sem série e sem medidas, nenhum personagem fica marcado como tentado, e os outros campos não mudam

#### Scenario: Banco em uso migrado pela 007 (teste automatizado)
- **WHEN** a 007 roda num banco migrado até a 006, com uma voz padrão, uma voz do usuário e uma voz de série com medidas
- **THEN** as três vozes continuam com todos os campos iguais, inclusive `projeto_id` e `medidas`, e não há violação de chave estrangeira

#### Scenario: Série apagada deixa as vozes sem dono (teste automatizado)
- **WHEN** uma série com uma voz gerada recebe `DELETE /api/projetos/:id`
- **THEN** a voz gerada continua, com `projeto_id` nulo, e as vozes padrão e do usuário continuam iguais

#### Scenario: Série inexistente recusada (teste automatizado)
- **WHEN** uma voz é gravada com `projeto_id` de uma série que não existe
- **THEN** o banco recusa a gravação

## REMOVED Requirements

### Requirement: Voz da série e medidas no banco
**Reason**: decisão do usuário (2026-12-11): apagar a série não apaga voz; o cenário "Série apagada leva as vozes dela" deixa de valer. O conteúdo segue no requisito "Voz da série sem dono no banco", com a migração 007.
**Migration**: `007_vozes_sem_dono.sql` troca o `ON DELETE CASCADE` de `vozes_locais.projeto_id` por `ON DELETE SET NULL`; as vozes de séries apagadas ficam com `projeto_id` nulo.
