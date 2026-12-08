## Context

A fila guarda todos os jobs na tabela `jobs`, sem limpeza. O store do frontend recebe a lista por `GET /api/jobs` e as mudanças pelo evento SSE `job_atualizado`. O estado do episódio em `rotas/episodios.ts` é lido do último job dos blocos dele.

## Decisions

**D1 · Contador pelo getter do store.** "Fila (N)" usa `pendentes.length + ativos.length`, getters que já existem. O resumo à esquerda ("N job(s) na fila") já usava os pendentes e não muda.

**D2 · "Tentar de novo" reaproveita o retomar.** `retomar_job` passa a aceitar `erro`, além de `interrompido`, e limpa também `sugestao`. Descartada a alternativa de criar um job novo com os mesmos parâmetros, que duplicaria o histórico e quebraria a referência usada pelos episódios.

**D3 · Remoção anunciada por SSE.** As rotas de descarte e de limpeza emitem o evento novo `jobs_removidos { ids }`. O store tira esses ids da lista, e assim o dock e a tela se atualizam sem recarregar.

**D4 · Alerta sem estado de "visto".** O alerta conta os jobs em `erro`. Ele some quando o usuário tenta de novo ou descarta esses jobs. Descartada a alternativa de uma coluna `erro_visto_em`, que pediria migração para pouco ganho.

**D5 · Tela Jobs com `v-data-table-server`.** A tela busca o histórico em `GET /api/jobs/historico`, 50 por página (`LIMIT 50 OFFSET (pagina − 1) × 50`, ordenado por `criado_em DESC, rowid DESC`, com `COUNT(*)` para o total). O filtro por chips de situação vem da query `?status=erro` (o alerta abre `/jobs?status=erro`). A tela recarrega a página atual nos eventos `job_atualizado` e `jobs_removidos`, com espera de 500 ms para agrupar rajadas. O título do projeto vem de `listar_projetos`, mapeado por `projeto_id`; se o projeto não existe mais, a coluna fica com "—". O store do dock continua com `GET /api/jobs` completo: a limpeza por idade mantém essa lista curta. Descartada a paginação só no cliente, que carregaria tudo a cada visita.

**D6 · "Limpar concluídos" só apaga concluídos.** Jobs com erro e interrompidos ficam até serem descartados um a um. Assim um erro nunca some sem o usuário ver. A limpeza pede confirmação em diálogo do Vuetify.

**D7 · Coluna `finalizado_em` (migration 019).** `ALTER TABLE jobs ADD COLUMN finalizado_em INTEGER`, preenchida nos finalizados com `COALESCE(cancelado_em, criado_em)`, e um índice em `(status, finalizado_em)` para a limpeza. As funções que mudam o job para `concluido`, `erro` ou `interrompido` em `fila_jobs.ts` passam a receber `agora` (do relógio do executor) e gravam o campo no mesmo `UPDATE`. A transição do boot (`executando` → `interrompido`) também grava. `retomar_job` zera o campo.

**D8 · Limpeza por idade no servidor.** Uma função pura `limpar_jobs_antigos(banco, agora)` apaga os concluídos com `finalizado_em` anterior a 7 dias e os com erro ou interrompidos anteriores a 30 dias, e devolve os ids, que são anunciados como `jobs_removidos`. Um job em `erro` só sai se existe um job mais novo com a mesma `referencia` (`NOT EXISTS` com `criado_em` maior): assim o card do episódio nunca perde o erro sozinho. A limpeza roda no boot, logo depois da transição dos jobs `executando`, e num `setInterval` de 24 horas, desligado no `parar()`. Os prazos ficam em constantes no módulo da fila. Descartado ler os prazos da configuração por variável de ambiente, que o usuário do app instalado não vê.

**D9 · Ações em lote no cliente, sem rota nova.** A tela guarda os ids selecionados da página atual e chama as rotas por job que já existem, uma de cada vez, no máximo 50 por vez. "Tentar de novo" ordena os selecionados por `criado_em` crescente antes de retomar: o executor pega os pendentes por `criado_em` e o job retomado mantém a data original, então retomar o mais antigo primeiro garante que ele comece antes dos outros. Cada ação vale só para os jobs em que faz sentido, e o botão mostra quantos são. Se uma chamada falhar, as demais seguem e a tela mostra quantas falharam. Descartada uma rota de lote no backend, que seria mais rápida mas dispensável para até 50 jobs.

## Risks / Trade-offs

- Descartar o job com erro de um bloco de episódio tira o card do episódio do estado "erro" (ele passa a "pronto" ou "pendente"). É aceitável, porque o usuário descartou o erro de propósito.
- Jobs finalizados antes da migration ficam com o término aproximado (o horário de criação), o que pode antecipar a limpeza deles em algumas horas.
- Retomar um job com erro cujo manipulador falha de novo devolve o job a `erro` com a mensagem nova; não há limite de tentativas.
