# esquema-banco Specification

## Purpose
Definir o esquema único do banco do workspace (tabelas, chaves, restrições e colunas que não existem mais) e o que acontece ao abrir um banco criado pelas migrações antigas.

## Requirements

### Requirement: Esquema inicial único
Um banco novo SHALL ser criado pela migração `001_esquema.sql`, seguida das migrações numeradas a partir de `002_`, e ficar com as tabelas `buscas`, `canais`, `canal_referencias`, `candidatos`, `cenas`, `config`, `documento_paginas`, `episodios`, `fatos_documento`, `formatos`, `jobs`, `linhas_do_tempo`, `migrations`, `pacotes`, `personagens`, `projetos`, `provedores`, `referencias`, `referencias_videos`, `sugestoes_cena`, `temas` e `vozes_locais`. Uma migração nova SHALL preservar os dados do banco em uso. A `003_formatos.sql` SHALL criar `formatos`, tirar `projetos.max_min_episodio` e dar a cada série existente a cópia do formato pronto Ficção com personagens, com `duracao_min` igual ao `max_min_episodio` que ela tinha e `formato_origem_id` `pronto:ficcao`. A `004_pacotes.sql` SHALL só criar a tabela `pacotes`, sem alterar nenhuma outra.

#### Scenario: Banco novo (teste automatizado)
- **WHEN** o banco é aberto num diretório vazio com a pasta de migrações do repositório
- **THEN** `migrations` tem `001_esquema.sql`, `002_projetos_sem_modelo.sql`, `003_formatos.sql` e `004_pacotes.sql`, existem exatamente as 22 tabelas listadas e não existe `sqlite_sequence`

#### Scenario: Reabrir não reaplica (teste automatizado)
- **WHEN** o mesmo banco é aberto de novo
- **THEN** nenhuma migração roda e `migrations` continua com 4 linhas

#### Scenario: Banco em uso preserva os dados (teste automatizado)
- **WHEN** um banco com só o `001_esquema.sql` aplicado, um projeto com `modelo` e `max_min_episodio` 7 e as chaves `ollama_modelo_texto` e `ollama_modelo_visao` é aberto
- **THEN** só a `002_projetos_sem_modelo.sql`, a `003_formatos.sql` e a `004_pacotes.sql` rodam, o projeto continua sem as colunas `modelo` e `max_min_episodio`, as duas chaves somem de `config` e o banco não é guardado de lado

#### Scenario: Série existente ganha o formato (teste automatizado)
- **WHEN** um banco com a `001` e a `002` aplicadas, uma série com `max_min_episodio` 7, 1 episódio e 2 cenas é aberto
- **THEN** a `003_formatos.sql` e a `004_pacotes.sql` rodam, a série, o episódio e as cenas continuam, a série tem `formato` igual aos dados do pronto Ficção com personagens com `duracao_min` 7 e `formato_origem_id` `pronto:ficcao`, e `PRAGMA foreign_keys` vale 1

#### Scenario: Banco com formatos ganha a tabela de pacotes (teste automatizado)
- **WHEN** um banco com a `001`, a `002` e a `003` aplicadas, uma série com formato, 2 episódios e 3 cenas é aberto
- **THEN** só a `004_pacotes.sql` roda, a série, os episódios e as cenas continuam iguais, a tabela `pacotes` existe vazia e `PRAGMA foreign_keys` vale 1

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

### Requirement: Tabela de pacotes
A tabela `pacotes` SHALL ter uma linha por episódio, com chave primária (`projeto_id`, `numero`) e chave estrangeira para `episodios` com exclusão em cascata, e as colunas `titulos` e `tags` (JSON), `titulo` (nulo até a escolha), `promessa`, `capa_conceito`, `capa_texto`, `capa_prompt`, `capa_variacao`, `capa_assinatura` (nulo sem capa), `aprovado_em` (nulo até a aprovação), `assinatura_roteiro` (nulo sem cenas escritas com o pacote), `descricao`, `criado_em` e `atualizado_em`.

#### Scenario: Pacote sem episódio recusado (teste automatizado)
- **WHEN** uma linha de `pacotes` é inserida para um episódio que não existe
- **THEN** o banco recusa a inserção

#### Scenario: Apagar em cascata (teste automatizado)
- **WHEN** um episódio com pacote é apagado, e depois a série de outro episódio com pacote é apagada
- **THEN** nos dois casos as linhas de `pacotes` somem junto

### Requirement: Idioma e licença da voz no banco
A migração `005_vozes_idioma_licenca.sql` SHALL acrescentar à tabela `vozes_locais` as colunas `idioma` (nulo, `pt` ou `en`), `fonte`, `licenca` e `link_fonte`, todas opcionais, preservando as vozes existentes. As vozes de id `padrao-...` já cadastradas SHALL ficar com `idioma` `pt`, e as demais sem idioma.

#### Scenario: Banco em uso migrado (teste automatizado)
- **WHEN** a migração roda num banco com as 14 vozes padrão, uma voz do usuário e personagens com voz
- **THEN** as 14 ficam com `idioma` `pt`, a voz do usuário fica sem idioma, e nenhuma voz nem personagem muda nos outros campos

#### Scenario: Idioma inválido recusado (teste automatizado)
- **WHEN** uma voz é gravada com `idioma` `es`
- **THEN** o banco recusa a gravação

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

### Requirement: Referência aprovada no banco
A tabela `personagens` SHALL ter `referencia_rodada` (inteiro, padrão 0, nunca negativo), `referencia_indice` (nulo ou de 1 a 4), `referencia_assinatura` e `referencia_aprovada_em` (nulos sem referência aprovada). A migração SHALL só acrescentar colunas, sem mudar as linhas existentes.

#### Scenario: Banco em uso migrado (teste automatizado)
- **WHEN** um banco com fichas da versão anterior é aberto
- **THEN** as fichas continuam iguais, com `referencia_rodada` 0 e as outras três colunas nulas

#### Scenario: Índice aprovado inválido (teste automatizado)
- **WHEN** uma ficha é gravada com `referencia_indice` 5 ou `referencia_rodada` -1
- **THEN** o banco recusa a gravação

### Requirement: Tabela de candidatas de referência
A tabela `candidatas_referencia` SHALL ter uma linha por candidata da rodada atual, com chave primária (`personagem_id`, `indice`), chave estrangeira para `personagens` com exclusão em cascata, `indice` de 1 a 4 e as colunas `assinatura`, `seed` e `criada_em`.

#### Scenario: Índice inválido e cascata (teste automatizado)
- **WHEN** uma candidata é gravada com `indice` 5, e depois a série de uma ficha com candidatas é apagada
- **THEN** o banco recusa a primeira gravação, e as candidatas da ficha somem com a série
