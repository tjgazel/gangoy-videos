# Spec Delta

## ADDED Requirements

### Requirement: Migration que recria tabela
Uma migration cujo arquivo começa com a linha `-- gangoy:sem-fk` SHALL rodar com as chaves estrangeiras desligadas: `PRAGMA foreign_keys=OFF` antes do `BEGIN`. Antes do `COMMIT` SHALL rodar `PRAGMA foreign_key_check`, e qualquer violação SHALL causar `ROLLBACK` com erro citando o arquivo. As chaves SHALL voltar a ficar ligadas depois, com sucesso ou com erro. Migration sem a marca SHALL rodar como hoje.

#### Scenario: Recriar projetos sem perder filhos (teste automatizado)
- **WHEN** a migration 015 é aplicada sobre um banco com 2 projetos, cenas e personagens
- **THEN** os projetos, as cenas e os personagens continuam lá, `num_cenas` aceita 60, `max_min_episodio` vale 3 nos projetos antigos e `PRAGMA foreign_keys` volta a 1

#### Scenario: Violação desfaz a migration (teste automatizado)
- **WHEN** uma migration marcada deixa uma cena apontando para um projeto inexistente
- **THEN** a migration é desfeita, o erro cita o arquivo e as chaves estrangeiras continuam ligadas
