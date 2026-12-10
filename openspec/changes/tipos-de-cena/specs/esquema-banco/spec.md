## MODIFIED Requirements

### Requirement: Restrições de valor
Toda coluna booleana SHALL aceitar só 0 ou 1, e as faixas descritas nas specs (por exemplo `max_min_episodio` de 3 a 10, `progresso` do job de 0 a 100) SHALL ser recusadas pelo banco fora delas. `cenas.tipo` SHALL aceitar só `grafico`, `imagem` ou `video_ia`, com padrão `imagem`. Datas de `canais` SHALL ser inteiros em milissegundos.

#### Scenario: Booleano inválido (teste automatizado)
- **WHEN** um canal é gravado com `feito_para_criancas = 2` ou um episódio com `frases_faltando = -1`
- **THEN** o banco recusa a gravação

#### Scenario: Tipo de cena inválido (teste automatizado)
- **WHEN** uma cena é gravada com `tipo = 'mapa'`, e outra sem `tipo`
- **THEN** o banco recusa a primeira e grava a segunda com `tipo` `imagem`

#### Scenario: Data do canal (teste automatizado)
- **WHEN** um canal é criado pela API
- **THEN** `criado_em` e `atualizado_em` são gravados como inteiro

### Requirement: Colunas e índices removidos
O esquema SHALL NOT ter `projetos.provedor_elenco`, `projetos.seguir_documento`, `projetos.modo_video`, `projetos.modelo_movimento`, `projetos.fallback_ken_burns` nem os índices `idx_jobs_status`, `idx_jobs_ordenar_pendentes` e `idx_cenas_projeto_ordem`, cujas consultas SHALL continuar cobertas por outro índice.

#### Scenario: Colunas ausentes (teste automatizado)
- **WHEN** as colunas de `projetos` e os índices do banco novo são listados
- **THEN** `provedor_elenco`, `seguir_documento`, `modo_video`, `modelo_movimento`, `fallback_ken_burns` e os três índices não aparecem

#### Scenario: Fila ainda usa índice (teste automatizado)
- **WHEN** o plano (`EXPLAIN QUERY PLAN`) da busca do próximo job pendente é lido
- **THEN** ele usa um índice de `jobs`, sem varrer a tabela inteira
