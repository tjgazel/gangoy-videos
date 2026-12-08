-- F1 · T-2 · Cenas (C-3): geradas pelo enredo, ordem 1-based, seed determinístico
-- (DT-3: hex(sha256(projeto_id + ":cena:" + ordem))).
-- UNIQUE(projeto_id, ordem) garante uma única descrição por posição no projeto.
CREATE TABLE IF NOT EXISTS cenas (
  id          TEXT PRIMARY KEY,
  projeto_id  TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
  ordem       INTEGER NOT NULL CHECK (ordem >= 1),
  descricao   TEXT NOT NULL,
  seed        TEXT NOT NULL,
  criado_em   INTEGER NOT NULL,
  UNIQUE (projeto_id, ordem)
);

CREATE INDEX IF NOT EXISTS idx_cenas_projeto_ordem ON cenas (projeto_id, ordem);
