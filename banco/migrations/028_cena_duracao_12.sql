-- gangoy:sem-fk
-- visual-simples · D4 · Recria `cenas` para a faixa de duração por modo de vídeo: o CHECK de
-- `duracao_s` passa de 3 a 6 para 3 a 12 (Ken Burns aceita até 12 s; o movimento por IA continua
-- limitado a 6 pela validação do enredo e da edição). Mesmas colunas, defaults e índices.
CREATE TABLE cenas_novo (
  id          TEXT PRIMARY KEY,
  projeto_id  TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
  ordem       INTEGER NOT NULL CHECK (ordem >= 1),
  descricao   TEXT NOT NULL,
  seed        TEXT NOT NULL,
  criado_em   INTEGER NOT NULL,
  texto_fala TEXT,
  falante TEXT,
  duracao_s INTEGER NOT NULL DEFAULT 5 CHECK (duracao_s BETWEEN 3 AND 12),
  prompt_visual TEXT,
  episodio INTEGER NOT NULL DEFAULT 1 CHECK (episodio >= 1),
  presentes TEXT,
  variacao INTEGER NOT NULL DEFAULT 0,
  assinatura_voz TEXT,
  assinatura_imagem TEXT,
  assinatura_video TEXT,
  voz_audio TEXT,
  prompt_visual_pt TEXT,
  prompt_movimento TEXT,
  prompt_movimento_pt TEXT,
  sinc_visual TEXT,
  sinc_movimento TEXT,
  UNIQUE (projeto_id, ordem)
);

INSERT INTO cenas_novo (id, projeto_id, ordem, descricao, seed, criado_em, texto_fala, falante, duracao_s,
  prompt_visual, episodio, presentes, variacao, assinatura_voz, assinatura_imagem, assinatura_video, voz_audio,
  prompt_visual_pt, prompt_movimento, prompt_movimento_pt, sinc_visual, sinc_movimento)
SELECT id, projeto_id, ordem, descricao, seed, criado_em, texto_fala, falante, duracao_s,
  prompt_visual, episodio, presentes, variacao, assinatura_voz, assinatura_imagem, assinatura_video, voz_audio,
  prompt_visual_pt, prompt_movimento, prompt_movimento_pt, sinc_visual, sinc_movimento
FROM cenas;

DROP TABLE cenas;
ALTER TABLE cenas_novo RENAME TO cenas;
CREATE INDEX idx_cenas_projeto_ordem ON cenas (projeto_id, ordem);
