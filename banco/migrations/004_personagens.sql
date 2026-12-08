-- F1 · T-2 · Personagens (C-2): ligadas a um projeto.
-- `seed` é o hash determinístico (DT-2: hex(sha256(projeto_id + ":" + nome))).
-- UNIQUE(projeto_id, nome) impede nomes duplicados no mesmo projeto.
CREATE TABLE IF NOT EXISTS personagens (
  id               TEXT PRIMARY KEY,
  projeto_id       TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
  nome             TEXT NOT NULL,
  descricao_visual TEXT NOT NULL,
  seed             TEXT NOT NULL,
  criado_em        INTEGER NOT NULL,
  UNIQUE (projeto_id, nome)
);

CREATE INDEX IF NOT EXISTS idx_personagens_projeto ON personagens (projeto_id);
