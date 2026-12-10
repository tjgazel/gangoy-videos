# Proposal

## Why

O esquema do banco é hoje a soma de 43 migrações (001 a 043), com `ALTER TABLE` empilhados, colunas que ninguém usa, chaves estrangeiras faltando e 21 testes presos a números de migração. Como a migração 041 já apagou todos os projetos e o app ainda não tem usuários com dados a preservar, este é o momento barato de trocar tudo por um esquema único e limpo.

## What Changes

- **BREAKING** As migrações 001–043 dão lugar a um único `banco/migrations/001_esquema.sql`, com o esquema efetivo atual já limpo; migrações novas seguem a partir de `002_*`.
- **BREAKING** Banco antigo: ao abrir um `gangoy.sqlite` cuja tabela `migrations` cita um arquivo que não existe na pasta, o app não apaga nada: renomeia o arquivo (e o `-wal`/`-shm`) para `gangoy.sqlite.antigo-<AAAAMMDD-HHMMSS>`, cria um banco novo e registra no log. Referências, vozes locais, credenciais e configurações do banco antigo não são copiadas (ficam no arquivo renomeado).
- Limpezas no esquema: saem `projetos.provedor_elenco`, `projetos.seguir_documento` e a tabela órfã `sqlite_sequence`; `projetos.canal_id` passa a `NOT NULL` com `ON DELETE RESTRICT`; `documento_paginas.projeto_id` e `jobs.projeto_id` (anulável) ganham chave estrangeira com `ON DELETE CASCADE`; saem os índices redundantes `idx_jobs_status`, `idx_jobs_ordenar_pendentes` e `idx_cenas_projeto_ordem`; booleanos e faixas ganham `CHECK`; datas de `canais` passam a inteiro em ms.
- `excluir_projeto` passa a apagar só o projeto e confiar no `CASCADE`.
- Os testes presos a migrações antigas saem; entra `testes/backend/nucleo/esquema.test.ts`, que confere o esquema final. Os testes que inserem projeto sem canal passam a usar um canal semente de `testes/apoio/`.
- Requisitos e cenários das specs que descrevem migrações antigas (010, 011/014, 017, 019, 022, 029, 030, 038, 040, 041) saem ou são reescritos sem elas.

**Ordem:** esta change só é implementada **depois** de `narracao-primeiro` e `resumo-fiel-documento` serem arquivadas; a tarefa 1 confere isso e que não há migração além de `043`.

## Capabilities

### New Capabilities
- `esquema-banco`: esquema único do banco (tabelas, chaves, restrições e colunas que não existem mais) e o arquivamento do banco antigo.

### Modified Capabilities
- `banco-migracoes`: cenários deixam de citar a migração 015; numeração recomeça em `001_esquema.sql`.
- `canais`: sai o requisito "Recomeço do banco" (migração 041).
- `configuracao-provedores`: sai a regra e o cenário da migração 038.
- `episodios`: sai o cenário de migração de "Aprovação do plano".
- `fila-jobs`: sai o preenchimento por migração em "Momento de término do job".
- `personagens`: saem os cenários de migração de fichas e faixa etária.
- `projetos`: saem as menções a migrações em checkpoint, modo de vídeo e máximo de minutos; sai "Migração do modo" (vinda de `resumo-fiel-documento`).

## Impact

- `banco/migrations/` (43 arquivos removidos, 1 criado), `backend/nucleo/banco.ts`, `backend/projetos/projetos.ts`, `backend/canais/canais.ts`.
- `testes/backend/nucleo/` (21 testes de migração removidos, `esquema.test.ts` novo), `testes/apoio/`, cerca de 19 testes que criam projeto sem canal, trechos de `pares_traducao`, `voz_migracoes` e `projetos_movimento`.
- Quem tem um banco local perde o acesso direto aos dados antigos (o arquivo fica guardado ao lado).

## Fora do escopo

- Renomear `projetos` para `series` e `projeto_id` para `serie_id` (cerca de 184 arquivos): change própria.
- Remover campos do fluxo antigo ainda usados no código: `duracao_cena_s`, `num_cenas`, `cenas.duracao_s`, `fallback_ken_burns`, `modo_voz`/`voz_narrador`, `resolucao`, `falante`.
- Chave estrangeira das tabelas do episódio (`cenas`, `linhas_do_tempo`, `fatos_documento`) para `episodios(projeto_id, numero)` (ver design).
- Copiar dados do banco antigo para o novo.
