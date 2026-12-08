-- F3 · T-5 · Voz por projeto/personagem/cena (spec: voz-tts / projetos / personagens):
-- modo_voz ("narrado" | "personagens"), voz_narrador, voz do personagem e
-- fala por cena. Compatibilidade: cena sem texto_fala (enredo anterior à F3)
-- usa `descricao` na síntese. SQLite ADD COLUMN com DEFAULT preenche as
-- linhas existentes; colunas NULLáveis chegam vazias.
ALTER TABLE projetos ADD COLUMN modo_voz TEXT NOT NULL DEFAULT 'narrado' CHECK (modo_voz IN ('narrado', 'personagens'));
ALTER TABLE projetos ADD COLUMN voz_narrador TEXT DEFAULT 'pf_dora';
ALTER TABLE personagens ADD COLUMN voz TEXT;
ALTER TABLE cenas ADD COLUMN texto_fala TEXT;
ALTER TABLE cenas ADD COLUMN falante TEXT;
