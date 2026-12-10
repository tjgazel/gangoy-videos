# esquema-banco Specification

## Purpose
Definir o esquema único do banco do workspace (tabelas, chaves, restrições e colunas que não existem mais) e o que acontece ao abrir um banco criado pelas migrações antigas.

## Requirements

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

### Requirement: Série sempre ligada a um canal
`projetos.canal_id` SHALL ser obrigatório no banco e SHALL impedir a exclusão de um canal que ainda tenha séries (`ON DELETE RESTRICT`).

#### Scenario: Projeto sem canal recusado (teste automatizado)
- **WHEN** um projeto é inserido direto no banco com `canal_id` nulo ou inexistente
- **THEN** o banco recusa a inserção

#### Scenario: Canal com série não sai (teste automatizado)
- **WHEN** um canal com 1 projeto é apagado direto no banco
- **THEN** o banco recusa a exclusão e o canal e o projeto continuam

### Requirement: Exclusão do projeto em cascata
Apagar um projeto SHALL apagar, pelo próprio banco, as cenas, personagens, episódios, páginas do documento, fatos, sugestões, linhas do tempo e jobs dele. Um job sem projeto (`projeto_id` nulo) SHALL ser aceito.

#### Scenario: Excluir pela API (teste automatizado)
- **WHEN** um projeto com cena, personagem, episódio, página do documento, linha do tempo e job recebe `DELETE /api/projetos/:id`
- **THEN** nenhuma dessas tabelas tem mais linha com o `projeto_id` dele

#### Scenario: Job sem projeto (teste automatizado)
- **WHEN** um job é criado sem `projeto_id`
- **THEN** o job é gravado e aparece na fila

### Requirement: Restrições de valor
Toda coluna booleana SHALL aceitar só 0 ou 1, e as faixas descritas nas specs (por exemplo `max_min_episodio` de 3 a 10, `progresso` do job de 0 a 100) SHALL ser recusadas pelo banco fora delas. Datas de `canais` SHALL ser inteiros em milissegundos.

#### Scenario: Booleano inválido (teste automatizado)
- **WHEN** um projeto é gravado com `fallback_ken_burns = 2` ou um episódio com `frases_faltando = -1`
- **THEN** o banco recusa a gravação

#### Scenario: Data do canal (teste automatizado)
- **WHEN** um canal é criado pela API
- **THEN** `criado_em` e `atualizado_em` são gravados como inteiro

### Requirement: Colunas e índices removidos
O esquema SHALL NOT ter `projetos.provedor_elenco`, `projetos.seguir_documento`, `projetos.modelo` nem os índices `idx_jobs_status`, `idx_jobs_ordenar_pendentes` e `idx_cenas_projeto_ordem`, cujas consultas SHALL continuar cobertas por outro índice.

#### Scenario: Colunas ausentes (teste automatizado)
- **WHEN** as colunas de `projetos` e os índices do banco novo são listados
- **THEN** `provedor_elenco`, `seguir_documento`, `modelo` e os três índices não aparecem

#### Scenario: Fila ainda usa índice (teste automatizado)
- **WHEN** o plano (`EXPLAIN QUERY PLAN`) da busca do próximo job pendente é lido
- **THEN** ele usa um índice de `jobs`, sem varrer a tabela inteira

### Requirement: Banco antigo guardado
Ao abrir um banco cuja tabela `migrations` cita um arquivo que não existe na pasta de migrações, o sistema SHALL NOT apagar dados: SHALL renomear o arquivo e os seus `-wal` e `-shm` para `<nome>.antigo-<AAAAMMDD-HHMMSS>`, criar um banco novo no lugar e registrar no log o nome do arquivo guardado. Se a renomeação falhar, a abertura SHALL falhar com erro em pt-BR que cita o arquivo.

#### Scenario: Banco das migrações antigas (teste automatizado)
- **WHEN** o banco é aberto sobre um arquivo cuja `migrations` tem `041_canais.sql` e 1 projeto
- **THEN** existe `gangoy.sqlite.antigo-<data>` com o projeto, o banco novo tem em `migrations` todas as migrações da pasta e o log cita o arquivo guardado

#### Scenario: Renomeação falha (teste automatizado)
- **WHEN** o arquivo antigo não pode ser renomeado
- **THEN** a abertura falha com mensagem em pt-BR que cita o arquivo, e ele continua intacto

As pastas `projetos/<alias>` das séries do banco antigo continuam no disco; uma série nova SHALL NOT receber um alias cuja pasta já existe (o alias ganha o sufixo `-2`, `-3`…), para não herdar mídia de outra série.

#### Scenario: Pasta de série antiga no disco (teste automatizado)
- **WHEN** uma série "Farol" é criada e as pastas `projetos/farol` e `projetos/farol-2` já existem
- **THEN** o alias da série nova é `farol-3`

### Requirement: Tabelas do radar
A tabela `temas` SHALL ter nome único (sem diferenciar maiúsculas), idiomas, palavras-chave, exclusões e termos em JSON, e `canal_id` opcional que SHALL virar nulo quando o canal é apagado. A tabela `buscas` SHALL pertencer a um tema, com `fonte` só `api` ou `ytdlp` e `estado` só `pendente`, `executando`, `concluida` ou `erro`. Apagar um tema SHALL apagar as suas buscas e os seus candidatos.

#### Scenario: Cascata do tema (teste automatizado)
- **WHEN** um tema com 2 buscas e 3 candidatos é apagado
- **THEN** não sobra nenhuma busca nem candidato dele

#### Scenario: Busca fora da lista (teste automatizado)
- **WHEN** uma busca é gravada com `fonte = 'site'`
- **THEN** o banco recusa a gravação

#### Scenario: Canal do tema apagado (teste automatizado)
- **WHEN** o canal de um tema é apagado
- **THEN** o tema continua, com `canal_id` nulo

### Requirement: Tabela de candidatos
A tabela `candidatos` SHALL pertencer a um tema, ser única por tema e id do canal no YouTube, ter `idioma` só `pt` ou `en`, `estado` só `novo`, `salvo`, `descartado` ou `referencia`, e `referencia_id` opcional que SHALL virar nulo quando a referência é apagada.

#### Scenario: Candidato repetido (teste automatizado)
- **WHEN** o mesmo canal do YouTube é gravado duas vezes no mesmo tema
- **THEN** o banco recusa a segunda gravação, e aceita o mesmo canal em outro tema

#### Scenario: Estado fora da lista (teste automatizado)
- **WHEN** um candidato é gravado com `estado = 'talvez'`
- **THEN** o banco recusa a gravação

#### Scenario: Referência apagada (teste automatizado)
- **WHEN** a referência de um candidato é apagada
- **THEN** o candidato continua, com `referencia_id` nulo
