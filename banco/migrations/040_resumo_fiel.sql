-- resumo-fiel-documento · 1.1 · D1 · `modo_documento` substitui `seguir_documento` (que fica no banco,
-- sem uso): ligado vira 'integral', desligado vira 'inspiracao'; projetos novos nascem em 'resumo'.
ALTER TABLE projetos ADD COLUMN modo_documento TEXT NOT NULL DEFAULT 'resumo'
  CHECK (modo_documento IN ('integral', 'resumo', 'inspiracao'));
ALTER TABLE projetos ADD COLUMN nivel_resumo TEXT NOT NULL DEFAULT 'equilibrado'
  CHECK (nivel_resumo IN ('essencial', 'equilibrado', 'detalhado'));
UPDATE projetos SET modo_documento = CASE WHEN seguir_documento = 0 THEN 'inspiracao' ELSE 'integral' END;

-- D2 · Fatos extraídos do recorte (modo resumo), na ordem do texto. `personagens` é JSON (array de
-- nomes); `episodio` fica NULL até "Gerar episódios". O fato está travado quando o seu episódio tem cenas.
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

-- Conferência invertida: termos da narração sem fonte no recorte (modo resumo).
ALTER TABLE episodios ADD COLUMN termos_sem_fonte INTEGER NOT NULL DEFAULT 0;
