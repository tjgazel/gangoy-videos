## MODIFIED Requirements

### Requirement: Restrições de valor
Toda coluna booleana SHALL aceitar só 0 ou 1, e as faixas descritas nas specs (por exemplo `progresso` do job de 0 a 100) SHALL ser recusadas pelo banco fora delas. `cenas.tipo` SHALL aceitar só `grafico`, `imagem` ou `video_ia`, com padrão `imagem`. Datas de `canais` SHALL ser inteiros em milissegundos.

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
O esquema SHALL NOT ter `projetos.provedor_elenco`, `projetos.seguir_documento`, `projetos.modelo`, `projetos.max_min_episodio`, `projetos.modo_video`, `projetos.modelo_movimento`, `projetos.fallback_ken_burns` nem os índices `idx_jobs_status`, `idx_jobs_ordenar_pendentes` e `idx_cenas_projeto_ordem`, cujas consultas SHALL continuar cobertas por outro índice.

#### Scenario: Colunas ausentes (teste automatizado)
- **WHEN** as colunas de `projetos` e os índices do banco novo são listados
- **THEN** `provedor_elenco`, `seguir_documento`, `modelo`, `max_min_episodio`, `modo_video`, `modelo_movimento`, `fallback_ken_burns` e os três índices não aparecem

#### Scenario: Fila ainda usa índice (teste automatizado)
- **WHEN** o plano (`EXPLAIN QUERY PLAN`) da busca do próximo job pendente é lido
- **THEN** ele usa um índice de `jobs`, sem varrer a tabela inteira

## ADDED Requirements

### Requirement: Tipos de cena e música no banco
Uma migração nova, marcada com `-- gangoy:sem-fk`, SHALL recriar `projetos` sem `modo_video`, `modelo_movimento` e `fallback_ken_burns` e acrescentar, em `cenas`, `tipo`, `grafico`, `efeito_en`, `efeito_pt` e `assinatura_efeito` e, em `episodios`, `musica`, preservando os dados. As cenas existentes SHALL ficar com `tipo` `imagem`, e as linhas do tempo gravadas na versão 1 SHALL ser apagadas.

#### Scenario: Banco em uso migrado (teste automatizado)
- **WHEN** a migração roda num banco com uma série em `movimento`, cenas, episódios e uma linha do tempo versão 1
- **THEN** a série, as cenas e os episódios continuam, sem as três colunas; as cenas ficam `imagem`, os episódios sem `musica`, a linha do tempo some e `PRAGMA foreign_keys` volta a 1

### Requirement: Referências das fichas preservadas na migração
A recriação de `projetos` SHALL partir do esquema em vigor depois da última migração e SHALL NOT recriar nem alterar `personagens` (com as colunas `referencia_*`) nem `candidatas_referencia`, cujas linhas continuam ligadas ao mesmo projeto.

#### Scenario: Ficha com referência migrada (teste automatizado)
- **WHEN** a migração roda num banco com uma ficha com referência aprovada e as candidatas da rodada atual
- **THEN** a ficha mantém `referencia_rodada`, `referencia_indice`, `referencia_assinatura` e `referencia_aprovada_em`, as candidatas continuam, e `PRAGMA foreign_key_check` não acusa nada
