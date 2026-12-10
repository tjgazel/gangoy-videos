## MODIFIED Requirements

### Requirement: Esquema inicial único
Um banco novo SHALL ser criado por uma única migração, `001_esquema.sql`, com as tabelas `buscas`, `canais`, `canal_referencias`, `candidatos`, `cenas`, `config`, `documento_paginas`, `episodios`, `fatos_documento`, `jobs`, `linhas_do_tempo`, `migrations`, `personagens`, `projetos`, `provedores`, `referencias`, `referencias_videos`, `sugestoes_cena`, `temas` e `vozes_locais`. Migrações novas SHALL seguir a numeração a partir de `002_`.

#### Scenario: Banco novo (teste automatizado)
- **WHEN** o banco é aberto num diretório vazio com a pasta de migrações do repositório
- **THEN** `migrations` tem só `001_esquema.sql`, existem exatamente as 20 tabelas listadas e não existe `sqlite_sequence`

#### Scenario: Reabrir não reaplica (teste automatizado)
- **WHEN** o mesmo banco é aberto de novo
- **THEN** nenhuma migração roda e `migrations` continua com 1 linha

## ADDED Requirements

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
