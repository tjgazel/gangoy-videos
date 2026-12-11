-- gangoy:sem-fk
-- apagar-serie · 1.1 (D7): `vozes_locais.projeto_id` passa de ON DELETE CASCADE a ON DELETE SET NULL, para que
-- apagar a série deixe a voz dela sem dono em vez de apagá-la. SQLite não altera a ação de uma chave
-- estrangeira: reconstrói a tabela com as colunas e CHECKs de 001 + 005 + 006 e copia as linhas.
-- Nenhuma tabela referencia `vozes_locais`.
CREATE TABLE vozes_locais_nova (
  id                     TEXT PRIMARY KEY,
  nome                   TEXT NOT NULL CHECK (length(trim(nome)) > 0),
  tipo                   TEXT NOT NULL CHECK (tipo IN ('desenhada', 'clonada')),
  descricao              TEXT,
  semente                INTEGER,
  arquivo_referencia     TEXT,
  transcricao_referencia TEXT,
  genero                 TEXT CHECK (genero IS NULL OR genero IN ('feminino', 'masculino')),
  faixa_etaria           TEXT CHECK (faixa_etaria IS NULL OR faixa_etaria IN ('crianca', 'adulto', 'idoso')),
  autorizacao_em         INTEGER,
  criada_em              INTEGER NOT NULL,
  idioma                 TEXT CHECK (idioma IS NULL OR idioma IN ('pt', 'en')),
  fonte                  TEXT,
  licenca                TEXT,
  link_fonte             TEXT,
  projeto_id             TEXT REFERENCES projetos(id) ON DELETE SET NULL,
  medidas                TEXT,
  CHECK (tipo <> 'desenhada' OR (descricao IS NOT NULL AND semente IS NOT NULL)),
  CHECK (tipo <> 'clonada' OR (arquivo_referencia IS NOT NULL AND autorizacao_em IS NOT NULL))
);

INSERT INTO vozes_locais_nova
  (id, nome, tipo, descricao, semente, arquivo_referencia, transcricao_referencia, genero, faixa_etaria,
   autorizacao_em, criada_em, idioma, fonte, licenca, link_fonte, projeto_id, medidas)
SELECT id, nome, tipo, descricao, semente, arquivo_referencia, transcricao_referencia, genero, faixa_etaria,
   autorizacao_em, criada_em, idioma, fonte, licenca, link_fonte, projeto_id, medidas
FROM vozes_locais;

DROP TABLE vozes_locais;
ALTER TABLE vozes_locais_nova RENAME TO vozes_locais;
