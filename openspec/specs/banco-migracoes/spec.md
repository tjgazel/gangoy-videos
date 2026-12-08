# banco-migracoes Specification

## Purpose
Garantir que o banco do workspace evolua sem ficar pela metade e que as chaves estrangeiras com cascade valham de verdade.

## Requirements

### Requirement: Migration em transação
Cada migration SHALL rodar numa transação junto com o seu registro na tabela `migrations`. Se falhar, SHALL desfazer tudo o que ela fez, não ser registrada e interromper a abertura do banco com erro em pt-BR que traz o nome do arquivo.

#### Scenario: Falha no meio da migration (teste automatizado)
- **WHEN** uma migration cria uma tabela e depois tem um comando inválido
- **THEN** a tabela não existe, a migration não está em `migrations` e o erro cita o nome do arquivo

#### Scenario: Reabrir depois de corrigir (teste automatizado)
- **WHEN** a migration com erro é corrigida e o banco é aberto de novo
- **THEN** ela é aplicada uma vez e as anteriores não rodam de novo

### Requirement: Chaves estrangeiras ativas
Depois das migrations, toda conexão aberta pelo backend SHALL ter `PRAGMA foreign_keys = ON`. Antes de ligar, o sistema SHALL apagar as linhas órfãs de tabelas cuja chave estrangeira tem `ON DELETE CASCADE`, registrando a quantidade no log; se restar violação em chave sem cascade, a abertura SHALL falhar com mensagem em pt-BR, sem apagar dados.

#### Scenario: Cascade funciona (teste automatizado)
- **WHEN** um projeto com personagens e cenas é apagado
- **THEN** os personagens e as cenas dele também somem

#### Scenario: Órfãos antigos limpos (teste automatizado)
- **WHEN** o banco é aberto com uma cena cujo `projeto_id` não existe em `projetos`
- **THEN** a cena é apagada, o log informa 1 linha removida e `PRAGMA foreign_keys` vale 1

#### Scenario: Filho sem pai recusado (teste automatizado)
- **WHEN** uma cena é inserida com `projeto_id` inexistente
- **THEN** o banco recusa a inserção

### Requirement: Migration que recria tabela
Uma migration cujo arquivo começa com a linha `-- gangoy:sem-fk` SHALL rodar com as chaves estrangeiras desligadas: `PRAGMA foreign_keys=OFF` antes do `BEGIN`. Antes do `COMMIT` SHALL rodar `PRAGMA foreign_key_check`, e qualquer violação SHALL causar `ROLLBACK` com erro citando o arquivo. As chaves SHALL voltar a ficar ligadas depois, com sucesso ou com erro. Migration sem a marca SHALL rodar como hoje.

#### Scenario: Recriar projetos sem perder filhos (teste automatizado)
- **WHEN** a migration 015 é aplicada sobre um banco com 2 projetos, cenas e personagens
- **THEN** os projetos, as cenas e os personagens continuam lá, `num_cenas` aceita 60, `max_min_episodio` vale 3 nos projetos antigos e `PRAGMA foreign_keys` volta a 1

#### Scenario: Violação desfaz a migration (teste automatizado)
- **WHEN** uma migration marcada deixa uma cena apontando para um projeto inexistente
- **THEN** a migration é desfeita, o erro cita o arquivo e as chaves estrangeiras continuam ligadas
