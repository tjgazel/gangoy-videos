-- pacote-publicacao · 1.2 (D2): só cria `pacotes`, uma linha por episódio (títulos, promessa, capa, descrição e tags).
-- Nenhuma tabela existente é alterada. Apagar o episódio (ou a série) apaga o pacote em cascata.
CREATE TABLE pacotes (
  projeto_id         TEXT NOT NULL,
  numero             INTEGER NOT NULL,
  titulos            TEXT NOT NULL DEFAULT '[]',
  titulo             TEXT,
  promessa           TEXT NOT NULL DEFAULT '',
  capa_conceito      TEXT NOT NULL DEFAULT '',
  capa_texto         TEXT NOT NULL DEFAULT '',
  capa_prompt        TEXT NOT NULL DEFAULT '',
  capa_variacao      INTEGER NOT NULL DEFAULT 0 CHECK (capa_variacao >= 0),
  capa_assinatura    TEXT,
  aprovado_em        INTEGER,
  assinatura_roteiro TEXT,
  descricao          TEXT NOT NULL DEFAULT '',
  tags               TEXT NOT NULL DEFAULT '[]',
  criado_em          INTEGER NOT NULL,
  atualizado_em      INTEGER NOT NULL,
  PRIMARY KEY (projeto_id, numero),
  FOREIGN KEY (projeto_id, numero) REFERENCES episodios(projeto_id, numero) ON DELETE CASCADE
);
