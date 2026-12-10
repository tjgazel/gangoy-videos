# Tasks

## 1. Pré-condições

- [x] 1.1 Conferir que `narracao-primeiro` e `resumo-fiel-documento` foram arquivadas (`openspec/changes/` só com `archive/` e esta change) e que `banco/migrations/` termina em `043_linhas_do_tempo.sql`; se houver `044_*` ou outra change mexendo no banco, parar e perguntar. Aplicar 001–043 num banco temporário fora do repositório e extrair `sqlite_master` como base da tarefa 3.1. Verificação: saída do `ls` e o esquema extraído. Cobre: pré-requisito de todas as tarefas (design D1).

## 2. Canal semente nos testes (ainda no esquema atual)

Cada lote troca a criação de projeto sem canal pelo helper e roda os próprios arquivos com `npx vitest run <arquivos>`; tudo passa no esquema atual, porque `canal_id` já existe. Cobre: esquema-banco "Série sempre ligada a um canal" (preparo).

- [x] 2.1 Criar `testes/apoio/canal_semente.ts` (grava um canal direto no banco e devolve o id; ver design D7) e usá-lo em `testes/apoio/auxiliar_enredo.ts`, `testes/backend/midia/assinatura_cena.test.ts`, `enfileirar_movimento.test.ts` e `job_render_imagem.test.ts`; os quatro passam.
- [x] 2.2 Lote B: `midia/job_render_imagem_com_video.test.ts`, `midia/render_duracao_cena.test.ts`, `modelos/projeto_visual.test.ts`, `projetos/estado_desatualizado.test.ts`, `projetos/estado_midia_cena_nova.test.ts`; os cinco passam.
- [x] 2.3 Lote C: `projetos/projetos.test.ts`, `projetos/projetos_alias.test.ts`, `projetos/servico_estado_projeto.test.ts`, `roteiro/rotas_cena_midia.test.ts`, `roteiro/rotas_episodio_midia.test.ts`; os cinco passam.
- [x] 2.4 Lote D: `sistema/boot_unificar.test.ts`, `sistema/trocar_workspace.test.ts`, `voz/job_sintetizar_voz.test.ts`, `voz/job_sintetizar_voz_pronuncia.test.ts`, `voz/job_transcrever_palavras.test.ts`; os cinco passam.
- [x] 2.5 Lote E: `voz/voz_voxcpm_sintese.test.ts`, `nucleo/banco_fk.test.ts` e `testes/frontend/cliente_api.test.ts` (só se gravar no banco); depois `npm test` inteiro verde.

## 3. Esquema único

- [x] 3.1 Teste primeiro: `testes/backend/nucleo/esquema.test.ts` com os cenários "Banco novo", "Reabrir não reaplica", "Projeto sem canal recusado", "Canal com série não sai", "Job sem projeto" (direto no banco), "Booleano inválido", "Colunas ausentes" e "Fila ainda usa índice"; ver falhar. Depois criar `banco/migrations/001_esquema.sql` (design D1, D3, D4, D5, D6) e remover as migrações 001–043 com `git rm`. Verificação: `npx vitest run testes/backend/nucleo/esquema.test.ts` verde. Cobre: esquema-banco "Esquema inicial único", "Série sempre ligada a um canal", "Restrições de valor", "Colunas e índices removidos".
- [x] 3.2 Remover com `git rm` os 21 testes presos a migrações (`testes/backend/nucleo/migration_*.test.ts`, `migracao_040_resumo_fiel.test.ts`, `migracao_041_canais.test.ts`) e tirar os trechos de migração de `traducao/pares_traducao.test.ts`, `voz/voz_migracoes.test.ts` (apagar o arquivo se sobrar vazio) e `projetos/projetos_movimento.test.ts`; renomear o cenário em `nucleo/banco_migracao_sem_fk.test.ts`. Verificação: os quatro arquivos passam. Cobre: banco-migracoes "Migration que recria tabela"; deltas REMOVED de canais, configuracao-provedores, episodios, fila-jobs, personagens e projetos.
- [x] 3.3 Rodar `npm test` e corrigir o que as FKs e CHECKs novos quebraram (por exemplo, job com `projeto_id` fictício), em lotes de até 5 arquivos; se precisar de mais de um lote, registrar 3.3.1, 3.3.2… aqui antes de editar. Verificação: `npm test` verde.

## 4. Código que confia no esquema

- [x] 4.1 Teste primeiro em `testes/backend/projetos/rotas_excluir_projeto.test.ts`: cenário "Excluir pela API" (cena, personagem, episódio, página do documento, linha do tempo e job somem) e atualizar o progresso de um job já apagado não lança. Depois reduzir `excluir_projeto` (`backend/projetos/projetos.ts:247`) a um único `DELETE` e tirar o comentário de `seguir_documento` (`:100`). Verificação: o teste passa. Cobre: esquema-banco "Exclusão do projeto em cascata".
- [x] 4.2 Teste primeiro em `testes/backend/canais/rotas_canais.test.ts`: cenário "Data do canal" (`typeof criado_em` no banco é `integer`). Depois tirar o `CAST` de `backend/canais/canais.ts:87`. Verificação: o teste e `canais.test.ts` passam. Cobre: esquema-banco "Restrições de valor".
- [x] 4.3 Teste primeiro em `testes/backend/fila/ciclo_job.test.ts`: cenário "Job sem projeto" pela fila (criado sem `projeto_id`, aparece na listagem). Conferir com `grep` que `provedor_elenco` e `seguir_documento` (coluna) não aparecem em `backend/`, `compartilhado/` e `frontend/src/`. Verificação: teste verde, `grep` vazio e `npm run typecheck` sem erro. Cobre: esquema-banco "Exclusão do projeto em cascata" (job sem projeto), "Colunas e índices removidos".

## 5. Banco antigo guardado

- [x] 5.1 Teste primeiro: `testes/backend/nucleo/banco_antigo.test.ts` com os cenários "Banco das migrações antigas" (banco com `041_canais.sql` em `migrations`, 1 projeto e arquivo `-wal`) e "Renomeação falha" (função de renomear injetada que lança). Depois implementar em `backend/nucleo/banco.ts` (design D2). Verificação: o teste novo, `banco_migracoes.test.ts`, `banco_migracao_sem_fk.test.ts` e `banco_fk.test.ts` passam. Cobre: esquema-banco "Banco antigo guardado".

## 6. Opcional: nomes de data

- Não feita (opcional, fica para outra change se o usuário aprovar): 6.1 Padronizar `criada_em`/`atualizada_em` para `criado_em`/`atualizado_em` em `referencias`, `referencias_videos`, `vozes_locais` e `linhas_do_tempo`: medir com `grep` os arquivos afetados e, se passar de 5, dividir em subtarefas antes de editar. Verificação: `npm test` e `npm run typecheck` verdes.

## 7. Verificação final

- [x] 7.1 Rodar `npm test`, `npm run typecheck` e `npx openspec validate consolidar-banco --strict`; conferir cada cenário de `specs/` contra o teste que o cobre. Verificação na tela com o usuário: abrir o app de desenvolvimento sobre o `gangoy.sqlite` antigo do workspace, ver o arquivo `.antigo-*` ao lado, o log citando-o, e criar canal e série no banco novo.

## Workflow follow-up

- Arquivar a change depois da revisão do usuário (`/opsx:archive`), conferindo que as specs `projetos` e `canais` ficaram sem menção a migrações numeradas.
