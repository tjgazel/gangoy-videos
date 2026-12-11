## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Tabela de pacotes
A tabela `pacotes` SHALL ter uma linha por episódio, com chave primária (`projeto_id`, `numero`) e chave estrangeira para `episodios` com exclusão em cascata, e as colunas `titulos` e `tags` (JSON), `titulo` (nulo até a escolha), `promessa`, `capa_conceito`, `capa_texto`, `capa_prompt`, `capa_variacao`, `capa_assinatura` (nulo sem capa), `aprovado_em` (nulo até a aprovação), `assinatura_roteiro` (nulo sem cenas escritas com o pacote), `descricao`, `criado_em` e `atualizado_em`.

#### Scenario: Pacote sem episódio recusado (teste automatizado)
- **WHEN** uma linha de `pacotes` é inserida para um episódio que não existe
- **THEN** o banco recusa a inserção

#### Scenario: Apagar em cascata (teste automatizado)
- **WHEN** um episódio com pacote é apagado, e depois a série de outro episódio com pacote é apagada
- **THEN** nos dois casos as linhas de `pacotes` somem junto
