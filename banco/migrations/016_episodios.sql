-- episodios-e-documento · D1 · Plano de episódios por projeto e episódio de cada cena.
-- Cenas antigas ficam no episódio 1; a `ordem` da cena continua global.
CREATE TABLE episodios (
  projeto_id  TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
  numero      INTEGER NOT NULL CHECK (numero >= 1),
  titulo      TEXT NOT NULL DEFAULT '',
  resumo      TEXT NOT NULL DEFAULT '',
  texto_fonte TEXT,
  PRIMARY KEY (projeto_id, numero)
);

ALTER TABLE cenas ADD COLUMN episodio INTEGER NOT NULL DEFAULT 1 CHECK (episodio >= 1);
