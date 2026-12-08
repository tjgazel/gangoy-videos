-- movimento-real-comfyui · D1 · Modelo de movimento do projeto (spec projetos): 'ltx' ou 'wan'
-- (o `modo_video` continua 'ken_burns' | 'movimento'), e se o app cai para o Ken Burns quando o
-- movimento falha. Os DEFAULTs preenchem os projetos existentes.
ALTER TABLE projetos ADD COLUMN modelo_movimento TEXT NOT NULL DEFAULT 'ltx' CHECK (modelo_movimento IN ('ltx', 'wan'));
ALTER TABLE projetos ADD COLUMN fallback_ken_burns INTEGER NOT NULL DEFAULT 1 CHECK (fallback_ken_burns IN (0, 1));
