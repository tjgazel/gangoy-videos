-- episodio-editavel · 1.1: assinaturas por cena (nulas até a cena ser gerada) e sugestões de edição por projeto.
ALTER TABLE cenas ADD COLUMN assinatura_voz TEXT;
ALTER TABLE cenas ADD COLUMN assinatura_imagem TEXT;
ALTER TABLE cenas ADD COLUMN assinatura_video TEXT;

CREATE TABLE IF NOT EXISTS sugestoes_cena (
  projeto_id TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
  ordem INTEGER NOT NULL,
  alvo TEXT NOT NULL CHECK (alvo IN ('fala', 'imagem')),
  conteudo TEXT NOT NULL,
  criado_em INTEGER NOT NULL,
  PRIMARY KEY (projeto_id, ordem, alvo)
);
