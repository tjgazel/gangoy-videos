-- Esquema único do banco do workspace.
-- Chaves estrangeiras e CHECKs ficam no próprio CREATE TABLE. Migrações novas começam em 002_.
-- `migrations` é criada pelo executor antes de qualquer arquivo; `config` também (por isso IF NOT EXISTS).

CREATE TABLE canais (
  id                  TEXT PRIMARY KEY,
  nome                TEXT NOT NULL,
  nome_chave          TEXT NOT NULL UNIQUE,
  publico             TEXT NOT NULL DEFAULT '',
  feito_para_criancas INTEGER NOT NULL DEFAULT 0 CHECK (feito_para_criancas IN (0, 1)),
  idioma              TEXT NOT NULL DEFAULT 'pt' CHECK (idioma IN ('pt', 'en')),
  marca               TEXT NOT NULL,
  criado_em           INTEGER NOT NULL,
  atualizado_em       INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS config (
  chave TEXT PRIMARY KEY NOT NULL,
  valor TEXT NOT NULL
);

CREATE TABLE provedores (
  provedor      TEXT NOT NULL,
  campo         TEXT NOT NULL,
  valor         TEXT NOT NULL,
  secreto       INTEGER NOT NULL CHECK (secreto IN (0, 1)),
  atualizado_em INTEGER NOT NULL,
  PRIMARY KEY (provedor, campo)
);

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

CREATE TABLE canal_referencias (
  canal_id      TEXT NOT NULL REFERENCES canais(id) ON DELETE CASCADE,
  referencia_id TEXT NOT NULL REFERENCES referencias(id) ON DELETE CASCADE,
  PRIMARY KEY (canal_id, referencia_id)
);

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

CREATE TABLE projetos (
  id                       TEXT PRIMARY KEY,
  titulo                   TEXT NOT NULL,
  descricao                TEXT NOT NULL DEFAULT '',
  modelo                   TEXT NOT NULL,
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
  max_min_episodio         INTEGER NOT NULL DEFAULT 3 CHECK (max_min_episodio BETWEEN 3 AND 10),
  documento_historia       TEXT,
  documento_nome           TEXT,
  documento_paginas_total  INTEGER,
  documento_pagina_inicio  INTEGER,
  documento_pagina_fim     INTEGER,
  plano_aprovado_em        INTEGER,
  visual                   TEXT,
  modo_documento           TEXT NOT NULL DEFAULT 'resumo' CHECK (modo_documento IN ('integral', 'resumo', 'inspiracao')),
  nivel_resumo             TEXT NOT NULL DEFAULT 'equilibrado' CHECK (nivel_resumo IN ('essencial', 'equilibrado', 'detalhado')),
  canal_id                 TEXT NOT NULL REFERENCES canais(id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX idx_projetos_alias ON projetos (alias);
CREATE INDEX idx_projetos_canal ON projetos (canal_id);
CREATE INDEX idx_projetos_criado_em ON projetos (criado_em DESC);

CREATE TABLE personagens (
  id                  TEXT PRIMARY KEY,
  projeto_id          TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
  nome                TEXT NOT NULL,
  descricao_visual    TEXT NOT NULL,
  seed                TEXT NOT NULL,
  criado_em           INTEGER NOT NULL,
  voz                 TEXT,
  genero              TEXT CHECK (genero IS NULL OR genero IN ('feminino', 'masculino')),
  origem              TEXT NOT NULL DEFAULT 'usuario' CHECK (origem IN ('usuario', 'modelo')),
  descricao_visual_en TEXT,
  sinc_visual         TEXT,
  tipo                TEXT NOT NULL DEFAULT 'personagem' CHECK (tipo IN ('personagem', 'objeto', 'cenario')),
  faixa_etaria        TEXT CHECK (faixa_etaria IN ('crianca', 'adulto', 'idoso')),
  UNIQUE (projeto_id, nome)
);

CREATE INDEX idx_personagens_projeto ON personagens (projeto_id);

CREATE TABLE cenas (
  id                      TEXT PRIMARY KEY,
  projeto_id              TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
  ordem                   INTEGER NOT NULL CHECK (ordem >= 1),
  descricao               TEXT NOT NULL,
  seed                    TEXT NOT NULL,
  criado_em               INTEGER NOT NULL,
  texto_fala              TEXT,
  falante                 TEXT,
  duracao_s               INTEGER NOT NULL DEFAULT 5 CHECK (duracao_s BETWEEN 3 AND 12),
  prompt_visual           TEXT,
  episodio                INTEGER NOT NULL DEFAULT 1 CHECK (episodio >= 1),
  presentes               TEXT,
  variacao                INTEGER NOT NULL DEFAULT 0,
  assinatura_voz          TEXT,
  assinatura_imagem       TEXT,
  assinatura_video        TEXT,
  voz_audio               TEXT,
  prompt_visual_pt        TEXT,
  prompt_movimento        TEXT,
  prompt_movimento_pt     TEXT,
  sinc_visual             TEXT,
  sinc_movimento          TEXT,
  cenario                 TEXT,
  pronuncia_estado        TEXT CHECK (pronuncia_estado IS NULL OR pronuncia_estado IN ('ok', 'revisar', 'nao_verificada')),
  pronuncia_semelhanca    REAL,
  pronuncia_trecho        TEXT,
  pronuncia_em            INTEGER,
  voz_palavras            TEXT,
  voz_palavras_assinatura TEXT,
  UNIQUE (projeto_id, ordem)
);

CREATE TABLE episodios (
  projeto_id       TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
  numero           INTEGER NOT NULL CHECK (numero >= 1),
  titulo           TEXT NOT NULL DEFAULT '',
  resumo           TEXT NOT NULL DEFAULT '',
  texto_fonte      TEXT,
  blocos           TEXT,
  pagina_inicio    INTEGER,
  pagina_fim       INTEGER,
  frases_faltando  INTEGER NOT NULL DEFAULT 0 CHECK (frases_faltando >= 0),
  concluido_em     INTEGER,
  memoria          TEXT,
  termos_sem_fonte INTEGER NOT NULL DEFAULT 0 CHECK (termos_sem_fonte >= 0),
  PRIMARY KEY (projeto_id, numero),
  CHECK (pagina_inicio IS NULL OR pagina_fim IS NULL OR pagina_inicio <= pagina_fim)
);

CREATE TABLE documento_paginas (
  projeto_id TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
  numero     INTEGER NOT NULL,
  rotulo     TEXT,
  texto      TEXT NOT NULL,
  PRIMARY KEY (projeto_id, numero)
);

CREATE TABLE fatos_documento (
  id          TEXT PRIMARY KEY,
  projeto_id  TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
  ordem       INTEGER NOT NULL,
  texto       TEXT NOT NULL,
  pagina      INTEGER NOT NULL,
  importancia TEXT NOT NULL CHECK (importancia IN ('essencial', 'relevante', 'detalhe')),
  personagens TEXT NOT NULL DEFAULT '[]',
  selecionado INTEGER NOT NULL DEFAULT 0 CHECK (selecionado IN (0, 1)),
  episodio    INTEGER
);

CREATE INDEX idx_fatos_documento_projeto ON fatos_documento (projeto_id, ordem);

CREATE TABLE sugestoes_cena (
  projeto_id TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
  ordem      INTEGER NOT NULL,
  alvo       TEXT NOT NULL CHECK (alvo IN ('fala', 'imagem')),
  conteudo   TEXT NOT NULL,
  criado_em  INTEGER NOT NULL,
  PRIMARY KEY (projeto_id, ordem, alvo)
);

CREATE TABLE linhas_do_tempo (
  projeto_id    TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
  episodio      INTEGER NOT NULL,
  versao        INTEGER NOT NULL,
  conteudo      TEXT NOT NULL,
  ajustes       TEXT NOT NULL,
  assinaturas   TEXT NOT NULL,
  criada_em     INTEGER NOT NULL,
  atualizada_em INTEGER NOT NULL,
  PRIMARY KEY (projeto_id, episodio)
);

-- `projeto_id` anulável: jobs de sistema não têm projeto.
CREATE TABLE jobs (
  id            TEXT PRIMARY KEY,
  nome          TEXT NOT NULL,
  gpu           TEXT,
  prioridade    TEXT NOT NULL CHECK (prioridade IN ('interativo', 'batch')),
  status        TEXT NOT NULL CHECK (status IN ('pendente', 'executando', 'concluido', 'erro', 'interrompido')),
  mensagem      TEXT,
  sugestao      TEXT,
  criado_em     INTEGER NOT NULL,
  referencia    TEXT,
  progresso     INTEGER NOT NULL DEFAULT 0 CHECK (progresso BETWEEN 0 AND 100),
  etapa         TEXT,
  projeto_id    TEXT REFERENCES projetos(id) ON DELETE CASCADE,
  cancelado_em  INTEGER,
  parametros    TEXT,
  iniciado_em   INTEGER,
  finalizado_em INTEGER
);

CREATE INDEX idx_jobs_fila ON jobs (status, gpu, prioridade, criado_em);
CREATE INDEX idx_jobs_status_finalizado_em ON jobs (status, finalizado_em);

CREATE TABLE temas (
  id             TEXT PRIMARY KEY,
  nome           TEXT NOT NULL,
  nome_chave     TEXT NOT NULL UNIQUE,
  idiomas        TEXT NOT NULL,
  palavras_chave TEXT NOT NULL,
  exclusoes      TEXT NOT NULL,
  termos         TEXT NOT NULL DEFAULT '{}',
  canal_id       TEXT REFERENCES canais(id) ON DELETE SET NULL,
  criado_em      INTEGER NOT NULL,
  atualizado_em  INTEGER NOT NULL
);

CREATE TABLE buscas (
  id             TEXT PRIMARY KEY,
  tema_id        TEXT NOT NULL REFERENCES temas(id) ON DELETE CASCADE,
  termos         TEXT NOT NULL,
  fonte          TEXT NOT NULL CHECK (fonte IN ('api', 'ytdlp')),
  estado         TEXT NOT NULL DEFAULT 'pendente' CHECK (estado IN ('pendente', 'executando', 'concluida', 'erro')),
  erro           TEXT,
  custo_estimado TEXT,
  custo_real     TEXT,
  painel         TEXT,
  parecer        TEXT,
  criada_em      INTEGER NOT NULL,
  concluida_em   INTEGER
);

CREATE TABLE candidatos (
  id                TEXT PRIMARY KEY,
  tema_id           TEXT NOT NULL REFERENCES temas(id) ON DELETE CASCADE,
  canal_yt_id       TEXT NOT NULL,
  nome              TEXT NOT NULL,
  url               TEXT NOT NULL,
  idioma            TEXT NOT NULL CHECK (idioma IN ('pt', 'en')),
  pais              TEXT,
  inscritos         INTEGER,
  views_total       INTEGER,
  num_videos        INTEGER,
  criado_no_youtube TEXT,
  amostra           TEXT NOT NULL,
  nota              REAL,
  componentes       TEXT,
  anterior          TEXT,
  parcial           INTEGER NOT NULL DEFAULT 0 CHECK (parcial IN (0, 1)),
  triagem           TEXT,
  estado            TEXT NOT NULL DEFAULT 'novo' CHECK (estado IN ('novo', 'salvo', 'descartado', 'referencia')),
  referencia_id     TEXT REFERENCES referencias(id) ON DELETE SET NULL,
  busca_id          TEXT REFERENCES buscas(id) ON DELETE SET NULL,
  criado_em         INTEGER NOT NULL,
  atualizado_em     INTEGER NOT NULL,
  UNIQUE (tema_id, canal_yt_id)
);
