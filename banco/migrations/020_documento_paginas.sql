-- documento-por-paginas · D3: páginas do documento (`numero` é a posição no arquivo) e intervalo por projeto e por episódio.
-- Projetos com documento antigo ganham 1 página com o texto atual, com intervalo 1 a 1.
CREATE TABLE documento_paginas (
  projeto_id TEXT NOT NULL,
  numero     INTEGER NOT NULL,
  rotulo     TEXT,
  texto      TEXT NOT NULL,
  PRIMARY KEY (projeto_id, numero)
);

ALTER TABLE projetos ADD COLUMN documento_paginas_total INTEGER;
ALTER TABLE projetos ADD COLUMN documento_pagina_inicio INTEGER;
ALTER TABLE projetos ADD COLUMN documento_pagina_fim INTEGER;
ALTER TABLE projetos ADD COLUMN seguir_documento INTEGER NOT NULL DEFAULT 1;

ALTER TABLE episodios ADD COLUMN pagina_inicio INTEGER;
ALTER TABLE episodios ADD COLUMN pagina_fim INTEGER;

INSERT INTO documento_paginas (projeto_id, numero, rotulo, texto)
  SELECT id, 1, NULL, documento_historia FROM projetos WHERE documento_historia IS NOT NULL;
UPDATE projetos
  SET documento_paginas_total = 1, documento_pagina_inicio = 1, documento_pagina_fim = 1
  WHERE documento_historia IS NOT NULL;
