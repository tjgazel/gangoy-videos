# Spec Delta

## Purpose
Garantir que o banco do workspace evolua sem ficar pela metade e que as chaves estrangeiras com cascade valham de verdade.

## ADDED Requirements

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
