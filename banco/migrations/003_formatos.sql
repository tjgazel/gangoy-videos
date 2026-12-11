-- gangoy:sem-fk
-- formatos · 1.2 (D9): tabela `formatos` e `projetos.formato` (JSON obrigatório, sem padrão) no lugar de
-- `max_min_episodio`. Cada série existente recebe a cópia do pronto Ficção com a duração que já tinha.
-- O literal abaixo repete `backend/formatos/prontos.ts` (um teste os compara).
CREATE TABLE formatos (
  id              TEXT PRIMARY KEY,
  nome            TEXT NOT NULL,
  descricao       TEXT NOT NULL DEFAULT '',
  origem          TEXT NOT NULL CHECK (origem IN ('referencias', 'zero', 'copia')),
  referencias_ids TEXT NOT NULL DEFAULT '[]',
  dados           TEXT NOT NULL,
  origem_campos   TEXT NOT NULL,
  criado_em       INTEGER NOT NULL,
  atualizado_em   INTEGER NOT NULL
);

CREATE TABLE projetos_novo (
  id                       TEXT PRIMARY KEY,
  titulo                   TEXT NOT NULL,
  descricao                TEXT NOT NULL DEFAULT '',
  resolucao                TEXT NOT NULL DEFAULT '720p' CHECK (resolucao IN ('720p', '1080p')),
  duracao_cena_s           INTEGER NOT NULL DEFAULT 7 CHECK (duracao_cena_s BETWEEN 3 AND 30),
  num_cenas                INTEGER NOT NULL DEFAULT 5 CHECK (num_cenas >= 0),
  enredo                   TEXT,
  criado_em                INTEGER NOT NULL,
  atualizado_em            INTEGER NOT NULL,
  alias                    TEXT,
  modo_voz                 TEXT NOT NULL DEFAULT 'narrado' CHECK (modo_voz IN ('narrado', 'personagens')),
  voz_narrador             TEXT DEFAULT 'pf_dora',
  modo_video               TEXT NOT NULL DEFAULT 'ken_burns' CHECK (modo_video IN ('ken_burns', 'movimento')),
  modelo_movimento         TEXT NOT NULL DEFAULT 'wan' CHECK (modelo_movimento IN ('wan')),
  fallback_ken_burns       INTEGER NOT NULL DEFAULT 1 CHECK (fallback_ken_burns IN (0, 1)),
  documento_historia       TEXT,
  documento_nome           TEXT,
  documento_paginas_total  INTEGER,
  documento_pagina_inicio  INTEGER,
  documento_pagina_fim     INTEGER,
  plano_aprovado_em        INTEGER,
  visual                   TEXT,
  modo_documento           TEXT NOT NULL DEFAULT 'resumo' CHECK (modo_documento IN ('integral', 'resumo', 'inspiracao')),
  nivel_resumo             TEXT NOT NULL DEFAULT 'equilibrado' CHECK (nivel_resumo IN ('essencial', 'equilibrado', 'detalhado')),
  canal_id                 TEXT NOT NULL REFERENCES canais(id) ON DELETE RESTRICT,
  formato                  TEXT NOT NULL,
  formato_origem_id        TEXT
);

INSERT INTO projetos_novo
  (id, titulo, descricao, resolucao, duracao_cena_s, num_cenas, enredo, criado_em, atualizado_em, alias,
   modo_voz, voz_narrador, modo_video, modelo_movimento, fallback_ken_burns, documento_historia, documento_nome,
   documento_paginas_total, documento_pagina_inicio, documento_pagina_fim, plano_aprovado_em, visual,
   modo_documento, nivel_resumo, canal_id, formato, formato_origem_id)
SELECT
  id, titulo, descricao, resolucao, duracao_cena_s, num_cenas, enredo, criado_em, atualizado_em, alias,
  modo_voz, voz_narrador, modo_video, modelo_movimento, fallback_ken_burns, documento_historia, documento_nome,
  documento_paginas_total, documento_pagina_inicio, documento_pagina_fim, plano_aprovado_em, visual,
  modo_documento, nivel_resumo, canal_id,
  json_object(
    'dados', json_set(
      json('{"forma":{"gancho":"Uma cena concreta que abre no meio da ação.","promessa_s":25,"fechamento":"Um desfecho que fecha o arco e deixa uma pergunta no ar.","ppm":150,"duracao_min":5},"corpo":{"tipo":"livre","orientacao":"Cenas encadeadas com personagens e diálogo, sem estrutura fixa."},"falas":"dialogo","tom":"Narrativo e envolvente, com emoção contida.","licoes":[],"estilo_cena":{"proporcao_grafico":0,"proporcao_video_ia":0.15,"graficos":["cartela"],"clima_musica":"Trilha cinematográfica, tensa e emotiva.","efeitos":"frequentes"}}'),
      '$.forma.duracao_min', max_min_episodio),
    'origem_campos', json_set(
      json('{"forma.gancho":"pronto","forma.promessa_s":"pronto","forma.fechamento":"pronto","forma.ppm":"pronto","forma.duracao_min":"pronto","corpo.tipo":"pronto","corpo.orientacao":"pronto","falas":"pronto","tom":"pronto","licoes":"pronto","estilo_cena.proporcao_grafico":"pronto","estilo_cena.proporcao_video_ia":"pronto","estilo_cena.graficos":"pronto","estilo_cena.clima_musica":"pronto","estilo_cena.efeitos":"pronto"}'),
      '$."forma.duracao_min"', 'voce')),
  'pronto:ficcao'
FROM projetos;

DROP TABLE projetos;
ALTER TABLE projetos_novo RENAME TO projetos;

CREATE UNIQUE INDEX idx_projetos_alias ON projetos (alias);
CREATE INDEX idx_projetos_canal ON projetos (canal_id);
CREATE INDEX idx_projetos_criado_em ON projetos (criado_em DESC);
