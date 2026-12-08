-- elenco-vozes-e-imagens · D3/D4: `cenas.presentes` (JSON com os nomes do cast presentes na cena; NULL nas
-- cenas antigas, que mantêm a regra do falante mais os nomes no texto) e `cenas.variacao` (índice da parte
-- de uma fala dividida; 0 não muda seed nem prompt).
ALTER TABLE cenas ADD COLUMN presentes TEXT;
ALTER TABLE cenas ADD COLUMN variacao INTEGER NOT NULL DEFAULT 0;
