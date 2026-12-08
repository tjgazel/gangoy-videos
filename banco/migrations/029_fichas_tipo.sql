ALTER TABLE personagens ADD COLUMN tipo TEXT NOT NULL DEFAULT 'personagem' CHECK (tipo IN ('personagem','objeto','cenario'));
ALTER TABLE cenas ADD COLUMN cenario TEXT;
