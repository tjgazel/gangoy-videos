-- F0 · T-9 · Fila de jobs (C-6 a C-10): job com GPU, prioridade, status,
-- falha estruturada (mensagem + sugestao) e instante de criação.
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  gpu TEXT,
  prioridade TEXT NOT NULL CHECK (prioridade IN ('interativo', 'batch')),
  status TEXT NOT NULL CHECK (status IN ('pendente', 'executando', 'concluido', 'erro', 'interrompido')),
  mensagem TEXT,
  sugestao TEXT,
  criado_em INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs (status);
CREATE INDEX IF NOT EXISTS idx_jobs_ordenar_pendentes ON jobs (prioridade, criado_em);
