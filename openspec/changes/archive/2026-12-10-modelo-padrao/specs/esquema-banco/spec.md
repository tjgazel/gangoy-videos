## MODIFIED Requirements

### Requirement: Esquema inicial único
Um banco novo SHALL ser criado pela migração `001_esquema.sql`, com as tabelas `buscas`, `canais`, `canal_referencias`, `candidatos`, `cenas`, `config`, `documento_paginas`, `episodios`, `fatos_documento`, `jobs`, `linhas_do_tempo`, `migrations`, `personagens`, `projetos`, `provedores`, `referencias`, `referencias_videos`, `sugestoes_cena`, `temas` e `vozes_locais`, seguida das migrações numeradas a partir de `002_`. Uma migração nova SHALL preservar os dados do banco em uso.

#### Scenario: Banco novo (teste automatizado)
- **WHEN** o banco é aberto num diretório vazio com a pasta de migrações do repositório
- **THEN** `migrations` tem `001_esquema.sql` e `002_projetos_sem_modelo.sql`, existem exatamente as 20 tabelas listadas e não existe `sqlite_sequence`

#### Scenario: Reabrir não reaplica (teste automatizado)
- **WHEN** o mesmo banco é aberto de novo
- **THEN** nenhuma migração roda e `migrations` continua com 2 linhas

#### Scenario: Banco em uso preserva os dados (teste automatizado)
- **WHEN** um banco com só o `001_esquema.sql` aplicado, um projeto com `modelo` e as chaves `ollama_modelo_texto` e `ollama_modelo_visao` é aberto
- **THEN** só a `002_projetos_sem_modelo.sql` roda, o projeto continua sem a coluna `modelo`, as duas chaves somem de `config` e o banco não é guardado de lado

### Requirement: Colunas e índices removidos
O esquema SHALL NOT ter `projetos.provedor_elenco`, `projetos.seguir_documento`, `projetos.modelo` nem os índices `idx_jobs_status`, `idx_jobs_ordenar_pendentes` e `idx_cenas_projeto_ordem`, cujas consultas SHALL continuar cobertas por outro índice.

#### Scenario: Colunas ausentes (teste automatizado)
- **WHEN** as colunas de `projetos` e os índices do banco novo são listados
- **THEN** `provedor_elenco`, `seguir_documento`, `modelo` e os três índices não aparecem

#### Scenario: Fila ainda usa índice (teste automatizado)
- **WHEN** o plano (`EXPLAIN QUERY PLAN`) da busca do próximo job pendente é lido
- **THEN** ele usa um índice de `jobs`, sem varrer a tabela inteira
