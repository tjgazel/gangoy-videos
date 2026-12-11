-- vozes-automaticas · 1.1 (D8): série dona da voz e medidas da voz em `vozes_locais`; data da tentativa de
-- voz automática em `personagens`. Só acrescenta colunas nulas: nenhuma linha existente muda nos outros campos.
-- `medidas` guarda o JSON com os 38 números do MFCC (e o F0) usado na checagem de semelhança.
ALTER TABLE vozes_locais ADD COLUMN projeto_id TEXT REFERENCES projetos(id) ON DELETE CASCADE;
ALTER TABLE vozes_locais ADD COLUMN medidas TEXT;
ALTER TABLE personagens ADD COLUMN voz_tentada_em INTEGER;
