-- F1 · T-2 · Projetos (C-1): título, modelo Ollama, estilo (LoRA opcional),
-- resolução, duração de cena, número de cenas e texto do enredo.
-- `enredo` é NULL até o usuário disparar `gerar-enredo` (F1 T-4).
CREATE TABLE IF NOT EXISTS projetos (
  id              TEXT PRIMARY KEY,
  titulo          TEXT NOT NULL,
  descricao       TEXT NOT NULL DEFAULT '',
  modelo          TEXT NOT NULL,
  estilo          TEXT,
  resolucao       TEXT NOT NULL DEFAULT '720p' CHECK (resolucao IN ('720p', '1080p')),
  duracao_cena_s  INTEGER NOT NULL DEFAULT 7  CHECK (duracao_cena_s BETWEEN 3 AND 30),
  num_cenas       INTEGER NOT NULL DEFAULT 5  CHECK (num_cenas BETWEEN 1 AND 30),
  enredo          TEXT,
  criado_em       INTEGER NOT NULL,
  atualizado_em   INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_projetos_criado_em ON projetos (criado_em DESC);
