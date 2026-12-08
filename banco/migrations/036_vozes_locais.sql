-- vozes-gratis · 2.2 · D3 · Vozes próprias do VoxCPM2, listadas no catálogo como `voxcpm/<id>`.
-- `desenhada`: descrição em texto + semente fixa. `clonada`: referência em
-- `<workspace>/vozes/<id>.wav` (WAV mono 24 kHz, caminho relativo ao workspace), transcrição
-- opcional e o instante da confirmação de autorização. Datas em epoch ms.
CREATE TABLE vozes_locais (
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
  CHECK (tipo <> 'desenhada' OR (descricao IS NOT NULL AND semente IS NOT NULL)),
  CHECK (tipo <> 'clonada' OR (arquivo_referencia IS NOT NULL AND autorizacao_em IS NOT NULL))
);
