-- vozes-ampliadas · 1.1 (D5): idioma e origem da voz em `vozes_locais`. Só acrescenta colunas nulas;
-- nenhuma voz nem personagem existente muda nos outros campos. Voz do usuário fica sem idioma (vale
-- para os dois conjuntos); as vozes `padrao-%` já cadastradas são do conjunto pt.
ALTER TABLE vozes_locais ADD COLUMN idioma TEXT CHECK (idioma IS NULL OR idioma IN ('pt', 'en'));
ALTER TABLE vozes_locais ADD COLUMN fonte TEXT;
ALTER TABLE vozes_locais ADD COLUMN licenca TEXT;
ALTER TABLE vozes_locais ADD COLUMN link_fonte TEXT;
UPDATE vozes_locais SET idioma = 'pt' WHERE id LIKE 'padrao-%';
