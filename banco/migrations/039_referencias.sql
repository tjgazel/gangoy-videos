-- estudar-referencias · 1.3 · D8 · Referências estudadas localmente: um canal, um vídeo avulso ou
-- um arquivo local (vídeo e arquivo viram um canal com 1 vídeo). A url é a normalizada e única
-- quando não nula (arquivo local tem url nula). `ficha_canal` e `ficha` guardam JSON
-- (FichaCanal e FichaVideo em compartilhado/contratos/referencias.ts). Datas em epoch ms;
-- `publicado_em` é a data ISO informada pelo YouTube.
CREATE TABLE referencias (
  id            TEXT PRIMARY KEY,
  tipo          TEXT NOT NULL CHECK (tipo IN ('canal', 'video', 'arquivo')),
  url           TEXT UNIQUE,
  nome          TEXT NOT NULL,
  idioma        TEXT,
  estado        TEXT NOT NULL CHECK (estado IN ('listando', 'pronta', 'estudando', 'estudada', 'erro')),
  erro          TEXT,
  ficha_canal   TEXT,
  criada_em     INTEGER NOT NULL,
  atualizada_em INTEGER NOT NULL,
  CHECK (tipo = 'arquivo' OR url IS NOT NULL)
);

-- `video_id`: id do YouTube ou nome do arquivo local.
CREATE TABLE referencias_videos (
  id            TEXT PRIMARY KEY,
  referencia_id TEXT NOT NULL REFERENCES referencias(id) ON DELETE CASCADE,
  video_id      TEXT NOT NULL,
  titulo        TEXT NOT NULL,
  duracao_s     REAL NOT NULL,
  views         INTEGER,
  publicado_em  TEXT,
  selecionado   INTEGER NOT NULL DEFAULT 0 CHECK (selecionado IN (0, 1)),
  estado        TEXT NOT NULL DEFAULT 'pendente' CHECK (estado IN ('pendente', 'estudando', 'estudado', 'erro')),
  erro          TEXT,
  ficha         TEXT,
  atualizada_em INTEGER NOT NULL,
  UNIQUE (referencia_id, video_id)
);
