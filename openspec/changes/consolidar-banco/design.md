# Design

## Context

O executor (`backend/nucleo/banco.ts:14-88`) aplica os `.sql` de `banco/migrations/` em ordem alfabética, cada um numa transação, registra em `migrations(nome, aplicada_em)` e depois roda `limpar_orfaos` (`:92`). A pasta vem de `config.ts:51` (`GANGOY_DIR_MIGRATIONS`) e o instalador a copia inteira (`electron-builder.yml:21`). O banco fica em `<workspace>/gangoy.sqlite` e é aberto em dois pontos: `servidor.ts:246` e `sistema/workspace.ts:25`. O esquema efetivo de 001–043 foi extraído (cópia de trabalho fora do repositório) e serve de base para `001_esquema.sql`.

## Goals / Non-Goals

**Goals:** esquema único e legível; integridade garantida pelo banco (FK e CHECK), não pelo código; testes que conferem o esquema final em vez de cada migração.

**Non-Goals:** mudar contratos da API (exceto tirar o que já não é usado) e trazer dados do banco antigo.

## Decisions

**D1. `001_esquema.sql` gerado do banco real, depois limpo à mão.** Aplicar 001–043 num banco vazio, ler `sqlite_master` e reescrever cada `CREATE TABLE` com as colunas em bloco (sem os `ALTER` colados). `linhas_do_tempo` segue o `043` real (`ajustes` e `assinaturas` `NOT NULL`), não o rascunho do design de `narracao-primeiro`. Descartado: reescrever do zero lendo as specs (risco de esquecer coluna usada pelo código).

**D2. Banco antigo: abrir, ler, fechar, renomear.** Antes de aplicar migrações, se o arquivo existe e a tabela `migrations` tem um nome que não está na pasta, a conexão é fechada (o Windows não renomeia arquivo aberto, e o fechamento faz o checkpoint do WAL), o arquivo e os `-wal`/`-shm` existentes são renomeados com o mesmo sufixo `.antigo-AAAAMMDD-HHMMSS` (hora local) e o banco é aberto de novo, vazio. Renomeação que falha lança erro em pt-BR citando o arquivo, sem tocar nele; para o teste provocar a falha, a função de renomear entra em `OpcoesBanco` (como o `log`), com `renameSync` como padrão. Descartados: apagar (perde vozes clonadas, referências e credenciais); copiar tabelas para o esquema novo (colunas divergentes, muito código para um uso único); regra "falta `001_esquema.sql` em `migrations`" (mais estreita, mas o usuário pediu a regra do nome ausente).

**D3. Chaves estrangeiras.** `projetos.canal_id NOT NULL REFERENCES canais(id) ON DELETE RESTRICT` (a API já dá 409 antes; o banco vira a última barreira). `documento_paginas.projeto_id` e `jobs.projeto_id` (anulável: jobs de sistema não têm projeto, ver `fila_jobs.ts:94`) com `ON DELETE CASCADE`. `excluir_projeto` (`projetos.ts:247`) passa a um único `DELETE FROM projetos`. Descartado: `ON DELETE SET NULL` em `jobs` (histórico de projeto apagado não tem onde abrir). Descartado nesta change: FK das tabelas do episódio para `episodios(projeto_id, numero)`, porque `enredo.ts:631` grava cenas com `episodio` padrão 1 sem linha em `episodios`, `enredo.ts:1124` e `rotas_episodios.ts:247` apagam e recriam episódios (o CASCADE apagaria cenas e linhas do tempo) e 49 testes inserem cenas direto.

**D4. Índices removidos estão cobertos.** `idx_jobs_status` é prefixo de `idx_jobs_fila (status, gpu, prioridade, criado_em)` e de `idx_jobs_status_finalizado_em`; `idx_jobs_ordenar_pendentes (prioridade, criado_em)` não serve às buscas da fila (`fila_jobs.ts:305,345` filtram `status = 'pendente'` e ordenam por expressão), que usam `idx_jobs_fila`; `idx_cenas_projeto_ordem` repete o índice do `UNIQUE (projeto_id, ordem)`. O teste confere com `EXPLAIN QUERY PLAN`.

**D5. CHECKs seguem as specs e os contratos Zod.** Booleanos `IN (0, 1)` em todas as colunas 0/1; faixas só onde a spec ou o contrato já limitam (`max_min_episodio` 3–10, `jobs.progresso` 0–100, contadores `>= 0`, `pagina_inicio <= pagina_fim`). Cada CHECK novo é conferido contra o contrato antes de entrar; na dúvida, fica de fora. Datas de `canais` passam a `INTEGER` (o código já grava números; o `CAST` de `canais.ts:87` sai).

**D6. Colunas removidas.** `provedor_elenco` não é lida pelo código; `seguir_documento` só aparece num comentário (`projetos.ts:100`) — o parâmetro `seguir_documento` de `enredo.ts:834,1255` é interno e não lê a coluna, então fica.

**D7. Testes.** `esquema.test.ts` abre um banco com a pasta real de migrações e lê `sqlite_master`, `pragma_table_info`, `pragma_foreign_key_list` e `pragma_index_list`. Um helper novo em `testes/apoio/` grava um canal semente direto no banco (o `canal_padrao.ts` atual cria pela API). Os 21 testes de migração saem; `banco_migracoes`, `banco_migracao_sem_fk` e `banco_fk` ficam, já que usam migrações sintéticas.

**D8. Remoções em massa.** Apagar as 43 migrações e os 21 testes obsoletos é feito com `git rm` em tarefas próprias e conferido pelo `git status`; o limite de 5 arquivos por tarefa vale para arquivos criados ou editados.

## Risks / Trade-offs

- [Quem tem banco local perde acesso direto a vozes, referências e credenciais] → o arquivo fica ao lado; o log diz qual é.
- [Voltar para uma versão antiga do app guarda o banco novo como "antigo"] → aceito; o arquivo não se perde.
- [Testes que criam job com `projeto_id` fictício passam a falhar pela FK] → a tarefa de FK roda a suíte e corrige em lotes de até 5 arquivos.
- [Job executando de um projeto excluído some da tabela] → o teste da exclusão confere que atualizar um job inexistente não lança.
- [`narracao-primeiro` ou outra change criar `044_*` antes desta] → a tarefa 1 para se houver migração além de `043`.
- [`REMOVED "Migração do modo"` só existe na spec depois de arquivar `resumo-fiel-documento`] → a tarefa 1 confere o arquivamento.

## Migration Plan

Deploy único: o app novo traz só `001_esquema.sql`; no primeiro boot, o banco antigo é guardado e um novo é criado. Rollback: reinstalar a versão anterior e renomear o arquivo `.antigo-*` de volta para `gangoy.sqlite`.

## Verificação na tela (7.1)

App de desenvolvimento aberto sobre o `gangoy.sqlite` do workspace (das 43 migrações): o log da API citou `gangoy.sqlite.antigo-20261209-215510`, os três arquivos (`.sqlite`, `-wal`, `-shm`) ficaram ao lado e o banco novo tem só `001_esquema.sql` em `migrations`. O primeiro uso pediu o workspace (o banco novo não tem `workspace_caminho`); confirmado o mesmo. Canal e série criados no banco novo (`canal_id` gravado, datas do canal `integer`).

Achado na verificação: a série nova "O Farol Abandonado" recebeu o alias `o-farol-abandonado`, cuja pasta (do banco antigo) ainda tinha cenas e vídeo final. `gerar_alias` passou a tratar pasta existente no disco como ocupada (a rota de criação passa a checagem do workspace).

