## Why

O botão do dock mostra "Fila (399)" porque conta todos os jobs já criados, inclusive os concluídos, e não o que de fato espera processamento. Quando um job falha, o único aviso é um toast que some em 7 segundos; não há lugar para ver o histórico nem para agir sobre os jobs com erro.

## What Changes

- O contador do botão da fila passa a contar só os jobs `pendente` e `executando`.
- Com algum job em `erro`, o dock mostra um alerta persistente com o número de erros, que leva à nova tela **Jobs**.
- Nova tela **Jobs** (`/jobs`, com item no menu lateral): histórico completo, do mais novo para o mais antigo, em páginas de 50, com filtro por situação e, em cada job, rótulo amigável, projeto, GPU, horário, mensagem e sugestão de erro.
- Nova rota `GET /api/jobs/historico?pagina=&status=`, paginada no servidor (50 por página, com o total).
- Migration `019_jobs_finalizado_em`: o job passa a guardar quando terminou (`finalizado_em`). Os jobs já finalizados recebem o horário de cancelamento ou, sem ele, o de criação. Retomar limpa o campo.
- Limpeza por idade: no boot e a cada 24 horas, saem os jobs concluídos terminados há mais de 7 dias e os com erro ou interrompidos terminados há mais de 30 dias. O job com erro mais recente de cada referência fica enquanto não houver um job mais novo nela, para o card do episódio não perder o erro.
- A tela Jobs mostra quando o job terminou e quanto tempo levou.
- Ações na tela: cancelar (pendente ou executando), tentar de novo (erro ou interrompido), descartar um job finalizado e limpar o histórico dos concluídos.
- "Retomar" passa a aceitar também jobs em `erro`, reexecutando com os mesmos parâmetros.
- Novas rotas: `DELETE /api/jobs/:id` (descartar job finalizado) e `DELETE /api/jobs?status=concluido` (limpar concluídos).
- O toast de fim de job ganha a ação "Ver jobs", que abre a tela nova.

Fora do escopo: prazos de limpeza editáveis pelo usuário (ficam fixos no código), mudanças no executor, na prioridade ou na ordem da fila, e o histórico dos jobs de projetos já excluídos.

## Capabilities

### New Capabilities
<!-- nenhuma -->

### Modified Capabilities
- `fila-jobs`: a retomada aceita jobs em `erro`, entram as rotas de descarte, de limpeza e de histórico paginado, a limpeza por idade, o dock conta só a fila real e alerta erros, e entra a tela Jobs com o histórico.

## Impact

- Backend: `backend/rotas/jobs.ts`, `backend/modulos/fila_jobs.ts`, `backend/modulos/executor_jobs.ts`, o boot em `backend/servidor.ts` e a migration nova em `banco/migrations/`.
- Frontend: `dock_jobs.vue`, `stores/fila.ts`, `api.ts`, `router.ts`, `rail_app.vue` e a nova tela `telas/jobs.vue`.
- Episódios: apagar o job com erro de um bloco faz o card do episódio sair do estado "erro" (o estado vem do último job do bloco em `rotas/episodios.ts`).
