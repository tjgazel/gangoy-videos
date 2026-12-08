-- F2 · T-1 · Alias do projeto: campo derivado do título,
-- usado como nome da pasta no workspace (projetos/<alias>/cena_<ordem>/).
-- SQLite não permite UNIQUE no ADD COLUMN; índice único via CREATE UNIQUE INDEX.
ALTER TABLE projetos ADD COLUMN alias TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_projetos_alias ON projetos(alias);
