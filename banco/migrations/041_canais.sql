-- estudio-base · 1.1 · D5 · Canais: o projeto passa a pertencer a um canal. `nome_chave` é o nome em
-- minúsculas e sem acento (único); `marca` é JSON. `canal_referencias` liga o canal às referências estudadas.
CREATE TABLE canais (
  id                  TEXT PRIMARY KEY,
  nome                TEXT NOT NULL,
  nome_chave          TEXT NOT NULL UNIQUE,
  publico             TEXT NOT NULL DEFAULT '',
  feito_para_criancas INTEGER NOT NULL DEFAULT 0 CHECK (feito_para_criancas IN (0, 1)),
  idioma              TEXT NOT NULL DEFAULT 'pt' CHECK (idioma IN ('pt', 'en')),
  marca               TEXT NOT NULL,
  criado_em           TEXT NOT NULL,
  atualizado_em       TEXT NOT NULL
);

CREATE TABLE canal_referencias (
  canal_id      TEXT NOT NULL REFERENCES canais(id) ON DELETE CASCADE,
  referencia_id TEXT NOT NULL REFERENCES referencias(id) ON DELETE CASCADE,
  PRIMARY KEY (canal_id, referencia_id)
);

-- Projetos antigos são apagados (não têm canal). As migrations rodam com as chaves estrangeiras
-- desligadas (backend/nucleo/banco.ts), então o ON DELETE CASCADE não age: os filhos saem explicitamente.
-- Jobs de projeto (referência com o id do projeto ou `projeto_id`) saem; os de referências ficam.
DELETE FROM jobs WHERE EXISTS (
  SELECT 1 FROM projetos p WHERE jobs.projeto_id = p.id OR jobs.referencia LIKE '%' || p.id || '%'
);
DELETE FROM fatos_documento;
DELETE FROM sugestoes_cena;
DELETE FROM documento_paginas;
DELETE FROM personagens;
DELETE FROM cenas;
DELETE FROM episodios;
DELETE FROM projetos;

ALTER TABLE projetos ADD COLUMN canal_id TEXT REFERENCES canais(id);
CREATE INDEX idx_projetos_canal ON projetos (canal_id);
