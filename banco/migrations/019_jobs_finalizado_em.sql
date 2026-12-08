-- fila-e-historico-jobs · D7: `jobs.finalizado_em` (epoch ms do término: concluido, erro ou interrompido;
-- NULL enquanto o job está ativo). Os já finalizados ficam com o término aproximado (cancelado_em ou criado_em).
ALTER TABLE jobs ADD COLUMN finalizado_em INTEGER;
UPDATE jobs SET finalizado_em = COALESCE(cancelado_em, criado_em) WHERE status IN ('concluido', 'erro', 'interrompido');
CREATE INDEX IF NOT EXISTS idx_jobs_status_finalizado_em ON jobs (status, finalizado_em);
