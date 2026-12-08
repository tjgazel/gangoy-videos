-- gangoy:sem-fk
-- episodios-e-documento · D4 · Recria `projetos`: o teto de 30 sai de `num_cenas` (passa a `>= 0`) e
-- entram `max_min_episodio`, `documento_historia` e `documento_nome`. Colunas de 003 e de 006 a 014
-- com os mesmos defaults e checks. A marca acima mantém as chaves desligadas (o DROP não apaga filhos).
CREATE TABLE projetos_novo (
  id                  TEXT PRIMARY KEY,
  titulo              TEXT NOT NULL,
  descricao           TEXT NOT NULL DEFAULT '',
  modelo              TEXT NOT NULL,
  estilo              TEXT,
  resolucao           TEXT NOT NULL DEFAULT '720p' CHECK (resolucao IN ('720p', '1080p')),
  duracao_cena_s      INTEGER NOT NULL DEFAULT 7  CHECK (duracao_cena_s BETWEEN 3 AND 30),
  num_cenas           INTEGER NOT NULL DEFAULT 5  CHECK (num_cenas >= 0),
  enredo              TEXT,
  criado_em           INTEGER NOT NULL,
  atualizado_em       INTEGER NOT NULL,
  alias               TEXT,
  modo_voz            TEXT NOT NULL DEFAULT 'narrado' CHECK (modo_voz IN ('narrado', 'personagens')),
  voz_narrador        TEXT DEFAULT 'pf_dora',
  checkpoint          TEXT,
  modo_video          TEXT NOT NULL DEFAULT 'ken_burns' CHECK (modo_video IN ('ken_burns', 'movimento')),
  modelo_movimento    TEXT NOT NULL DEFAULT 'ltx' CHECK (modelo_movimento IN ('ltx', 'wan')),
  fallback_ken_burns  INTEGER NOT NULL DEFAULT 1 CHECK (fallback_ken_burns IN (0, 1)),
  max_min_episodio    INTEGER NOT NULL DEFAULT 3 CHECK (max_min_episodio BETWEEN 1 AND 30),
  documento_historia  TEXT,
  documento_nome      TEXT
);

INSERT INTO projetos_novo (id, titulo, descricao, modelo, estilo, resolucao, duracao_cena_s, num_cenas, enredo,
  criado_em, atualizado_em, alias, modo_voz, voz_narrador, checkpoint, modo_video, modelo_movimento, fallback_ken_burns)
SELECT id, titulo, descricao, modelo, estilo, resolucao, duracao_cena_s, num_cenas, enredo,
  criado_em, atualizado_em, alias, modo_voz, voz_narrador, checkpoint, modo_video, modelo_movimento, fallback_ken_burns
FROM projetos;

DROP TABLE projetos;
ALTER TABLE projetos_novo RENAME TO projetos;

CREATE INDEX IF NOT EXISTS idx_projetos_criado_em ON projetos (criado_em DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_projetos_alias ON projetos(alias);
