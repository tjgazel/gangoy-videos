-- narracao-primeiro · 4.4 · D4 · Linha do tempo do episódio: uma por (projeto, episódio).
-- `conteudo` é o JSON versionado (contrato Zod) já com os ajustes aplicados; `ajustes` guarda os cortes e o
-- override do estilo da legenda; `assinaturas` guarda, por cena, o estado (voz, imagem, vídeo, texto) com que
-- foi montada, para o GET dizer se está desatualizada.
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
