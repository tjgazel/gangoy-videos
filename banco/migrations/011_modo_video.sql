-- video-ken-burns · Modo de vídeo por projeto (spec projetos): 'ken_burns' (zoom/pan sobre a
-- imagem da cena, na CPU) ou 'movimento' (vídeo gerado por IA; ainda indisponível). O DEFAULT
-- preenche os projetos existentes com 'ken_burns'.
ALTER TABLE projetos ADD COLUMN modo_video TEXT NOT NULL DEFAULT 'ken_burns' CHECK (modo_video IN ('ken_burns', 'movimento'));
