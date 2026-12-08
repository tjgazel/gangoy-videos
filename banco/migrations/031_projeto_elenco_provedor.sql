-- voz-provedores · 1.7 · D7 · Provedor do elenco automático por projeto.
-- 'local' (Kokoro) é o padrão; 'nuvem' (Kokoro + ElevenLabs) exige confirmação de custo
-- na síntese em lote. O DEFAULT preenche os projetos existentes.
ALTER TABLE projetos ADD COLUMN provedor_elenco TEXT NOT NULL DEFAULT 'local' CHECK (provedor_elenco IN ('local', 'nuvem'));
