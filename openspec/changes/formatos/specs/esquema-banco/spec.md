## MODIFIED Requirements

### Requirement: Esquema inicial único
Um banco novo SHALL ser criado pela migração `001_esquema.sql`, seguida das migrações numeradas a partir de `002_`, e ficar com as tabelas `buscas`, `canais`, `canal_referencias`, `candidatos`, `cenas`, `config`, `documento_paginas`, `episodios`, `fatos_documento`, `formatos`, `jobs`, `linhas_do_tempo`, `migrations`, `personagens`, `projetos`, `provedores`, `referencias`, `referencias_videos`, `sugestoes_cena`, `temas` e `vozes_locais`. Uma migração nova SHALL preservar os dados do banco em uso. A `003_formatos.sql` SHALL criar `formatos`, tirar `projetos.max_min_episodio` e dar a cada série existente a cópia do formato pronto Ficção com personagens, com `duracao_min` igual ao `max_min_episodio` que ela tinha e `formato_origem_id` `pronto:ficcao`.

#### Scenario: Banco novo (teste automatizado)
- **WHEN** o banco é aberto num diretório vazio com a pasta de migrações do repositório
- **THEN** `migrations` tem `001_esquema.sql`, `002_projetos_sem_modelo.sql` e `003_formatos.sql`, existem exatamente as 21 tabelas listadas e não existe `sqlite_sequence`

#### Scenario: Reabrir não reaplica (teste automatizado)
- **WHEN** o mesmo banco é aberto de novo
- **THEN** nenhuma migração roda e `migrations` continua com 3 linhas

#### Scenario: Banco em uso preserva os dados (teste automatizado)
- **WHEN** um banco com só o `001_esquema.sql` aplicado, um projeto com `modelo` e `max_min_episodio` 7 e as chaves `ollama_modelo_texto` e `ollama_modelo_visao` é aberto
- **THEN** só a `002_projetos_sem_modelo.sql` e a `003_formatos.sql` rodam, o projeto continua sem as colunas `modelo` e `max_min_episodio`, as duas chaves somem de `config` e o banco não é guardado de lado

#### Scenario: Série existente ganha o formato (teste automatizado)
- **WHEN** um banco com a `001` e a `002` aplicadas, uma série com `max_min_episodio` 7, 1 episódio e 2 cenas é aberto
- **THEN** só a `003_formatos.sql` roda, a série, o episódio e as cenas continuam, a série tem `formato` igual aos dados do pronto Ficção com personagens com `duracao_min` 7 e `formato_origem_id` `pronto:ficcao`, e `PRAGMA foreign_keys` vale 1

### Requirement: Restrições de valor
Toda coluna booleana SHALL aceitar só 0 ou 1, e as faixas descritas nas specs (por exemplo `progresso` do job de 0 a 100) SHALL ser recusadas pelo banco fora delas. Datas de `canais` SHALL ser inteiros em milissegundos.

#### Scenario: Booleano inválido (teste automatizado)
- **WHEN** um projeto é gravado com `fallback_ken_burns = 2` ou um episódio com `frases_faltando = -1`
- **THEN** o banco recusa a gravação

#### Scenario: Data do canal (teste automatizado)
- **WHEN** um canal é criado pela API
- **THEN** `criado_em` e `atualizado_em` são gravados como inteiro

### Requirement: Colunas e índices removidos
O esquema SHALL NOT ter `projetos.provedor_elenco`, `projetos.seguir_documento`, `projetos.modelo`, `projetos.max_min_episodio` nem os índices `idx_jobs_status`, `idx_jobs_ordenar_pendentes` e `idx_cenas_projeto_ordem`, cujas consultas SHALL continuar cobertas por outro índice.

#### Scenario: Colunas ausentes (teste automatizado)
- **WHEN** as colunas de `projetos` e os índices do banco novo são listados
- **THEN** `provedor_elenco`, `seguir_documento`, `modelo`, `max_min_episodio` e os três índices não aparecem

#### Scenario: Fila ainda usa índice (teste automatizado)
- **WHEN** o plano (`EXPLAIN QUERY PLAN`) da busca do próximo job pendente é lido
- **THEN** ele usa um índice de `jobs`, sem varrer a tabela inteira

## ADDED Requirements

### Requirement: Tabela de formatos
A tabela `formatos` SHALL ter `id`, `nome`, `descricao`, `origem` (só `referencias`, `zero` ou `copia`), `referencias_ids`, `dados` e `origem_campos` (os três em JSON), `criado_em` e `atualizado_em`. Os formatos prontos SHALL NOT ser gravados nela.

#### Scenario: Banco novo sem prontos (teste automatizado)
- **WHEN** o banco novo é aberto e a tabela `formatos` é lida
- **THEN** ela está vazia, e uma linha com `origem` `pronto` é recusada pelo banco

### Requirement: Formato da série no banco
`projetos.formato` SHALL ser JSON obrigatório (NOT NULL, sem valor padrão), com os dados e a origem dos campos da cópia. `projetos.formato_origem_id` SHALL ser texto nulo, sem chave estrangeira (pode apontar para um pronto), e SHALL ficar nulo quando o formato de origem é apagado.

#### Scenario: Projeto sem formato recusado (teste automatizado)
- **WHEN** um projeto é inserido direto no banco com `formato` nulo ou sem a coluna `formato`
- **THEN** o banco recusa a inserção

#### Scenario: Origem apagada (teste automatizado)
- **WHEN** o formato de origem de uma série é apagado pela API
- **THEN** a linha da série continua com o mesmo `formato` e `formato_origem_id` nulo
