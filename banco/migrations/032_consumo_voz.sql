-- voz-provedores · 1.7 · D6 · Ledger de voz: uma linha por síntese concluída.
-- Sem UNIQUE: regerar a mesma cena cria outra linha. Kokoro entra com 0 crédito para
-- os caracteres aparecerem no total.
CREATE TABLE consumo_voz (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  projeto_id TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
  ordem      INTEGER NOT NULL,
  provedor   TEXT NOT NULL CHECK (provedor IN ('kokoro', 'eleven')),
  modelo     TEXT NOT NULL,
  caracteres INTEGER NOT NULL CHECK (caracteres >= 0),
  creditos   INTEGER NOT NULL CHECK (creditos >= 0),
  criado_em  INTEGER NOT NULL
);

CREATE INDEX idx_consumo_voz_projeto_criado ON consumo_voz (projeto_id, criado_em);
