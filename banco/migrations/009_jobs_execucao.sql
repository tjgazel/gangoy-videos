-- executor-jobs · D-4 · Colunas de execução da fila persistida: progresso (0–100), etapa
-- legível, projeto_id (correlação com o projeto), cancelado_em (epoch ms; marca o
-- cancelamento pelo usuário) e parametros (JSON, para reexecutar o job retomado depois de
-- reiniciar o app). Índice para o executor achar o próximo pendente de cada recurso.
ALTER TABLE jobs ADD COLUMN progresso INTEGER NOT NULL DEFAULT 0;
ALTER TABLE jobs ADD COLUMN etapa TEXT;
ALTER TABLE jobs ADD COLUMN projeto_id TEXT;
ALTER TABLE jobs ADD COLUMN cancelado_em INTEGER;
ALTER TABLE jobs ADD COLUMN parametros TEXT;
CREATE INDEX IF NOT EXISTS idx_jobs_fila ON jobs (status, gpu, prioridade, criado_em);
