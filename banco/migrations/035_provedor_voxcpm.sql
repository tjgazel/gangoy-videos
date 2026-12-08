-- gangoy:sem-fk
-- vozes-gratis · 2.1 · D4 · Recria `consumo_voz` (032) e `consumo_voz_previa` (034) para o CHECK
-- aceitar o terceiro provedor (VoxCPM2, local, 0 crédito). Mesmas colunas, defaults e índices;
-- os dados existentes são copiados com o mesmo id.
CREATE TABLE consumo_voz_novo (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  projeto_id TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
  ordem      INTEGER NOT NULL,
  provedor   TEXT NOT NULL CHECK (provedor IN ('kokoro', 'eleven', 'voxcpm')),
  modelo     TEXT NOT NULL,
  caracteres INTEGER NOT NULL CHECK (caracteres >= 0),
  creditos   INTEGER NOT NULL CHECK (creditos >= 0),
  criado_em  INTEGER NOT NULL
);

INSERT INTO consumo_voz_novo (id, projeto_id, ordem, provedor, modelo, caracteres, creditos, criado_em)
SELECT id, projeto_id, ordem, provedor, modelo, caracteres, creditos, criado_em FROM consumo_voz;

DROP TABLE consumo_voz;
ALTER TABLE consumo_voz_novo RENAME TO consumo_voz;
CREATE INDEX idx_consumo_voz_projeto_criado ON consumo_voz (projeto_id, criado_em);

CREATE TABLE consumo_voz_previa_novo (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  provedor   TEXT NOT NULL CHECK (provedor IN ('kokoro', 'eleven', 'voxcpm')),
  modelo     TEXT NOT NULL,
  caracteres INTEGER NOT NULL CHECK (caracteres >= 0),
  creditos   INTEGER NOT NULL CHECK (creditos >= 0),
  criado_em  INTEGER NOT NULL
);

INSERT INTO consumo_voz_previa_novo (id, provedor, modelo, caracteres, creditos, criado_em)
SELECT id, provedor, modelo, caracteres, creditos, criado_em FROM consumo_voz_previa;

DROP TABLE consumo_voz_previa;
ALTER TABLE consumo_voz_previa_novo RENAME TO consumo_voz_previa;
CREATE INDEX idx_consumo_voz_previa_criado ON consumo_voz_previa (criado_em);
