-- projetos-e-cast · Gênero e origem do personagem (spec personagens): `genero` define a voz
-- (NULL = não definido); `origem` diz quem criou o personagem: 'usuario' (padrão, preenche os
-- existentes) ou 'modelo' (sugerido pelo enredo).
ALTER TABLE personagens ADD COLUMN genero TEXT CHECK (genero IS NULL OR genero IN ('feminino', 'masculino'));
ALTER TABLE personagens ADD COLUMN origem TEXT NOT NULL DEFAULT 'usuario' CHECK (origem IN ('usuario', 'modelo'));
