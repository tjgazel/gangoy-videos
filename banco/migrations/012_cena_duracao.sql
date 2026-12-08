-- projetos-e-cast · Duração por cena (spec enredo-cenas): o modelo escolhe 3 a 6 s por cena;
-- o DEFAULT 5 preenche as cenas existentes. `prompt_visual` guarda a descrição visual curta em
-- inglês (sujeito, ação, cenário, luz, enquadramento) usada como base do prompt de imagem; NULL
-- nas cenas antigas (o render cai na descrição).
ALTER TABLE cenas ADD COLUMN duracao_s INTEGER NOT NULL DEFAULT 5 CHECK (duracao_s BETWEEN 3 AND 6);
ALTER TABLE cenas ADD COLUMN prompt_visual TEXT;
