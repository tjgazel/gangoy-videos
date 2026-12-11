-- referencias-visuais · 2.1 (D4): referência visual aprovada de cada ficha e candidatas da rodada atual.
-- Só acrescenta colunas e uma tabela: nenhuma linha existente muda (a rodada começa em 0 e o resto fica nulo).
ALTER TABLE personagens ADD COLUMN referencia_rodada INTEGER NOT NULL DEFAULT 0 CHECK (referencia_rodada >= 0);
ALTER TABLE personagens ADD COLUMN referencia_indice INTEGER CHECK (referencia_indice IS NULL OR referencia_indice BETWEEN 1 AND 4);
ALTER TABLE personagens ADD COLUMN referencia_assinatura TEXT;
ALTER TABLE personagens ADD COLUMN referencia_aprovada_em INTEGER;

CREATE TABLE candidatas_referencia (
  personagem_id TEXT NOT NULL REFERENCES personagens(id) ON DELETE CASCADE,
  indice        INTEGER NOT NULL CHECK (indice BETWEEN 1 AND 4),
  assinatura    TEXT NOT NULL,
  seed          TEXT NOT NULL,
  criada_em     INTEGER NOT NULL,
  PRIMARY KEY (personagem_id, indice)
);
