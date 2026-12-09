-- vozes-padrao · 3.3 · D7 · O ElevenLabs saiu do app: some o consumo de voz (032, 034, refeitas na
-- 035) e as configurações do ElevenLabs salvas em `provedores` (chave cifrada, cota, preço e câmbio).
-- A coluna `projetos.provedor_elenco` e o DEFAULT 'pf_dora' de `voz_narrador` ficam no esquema, sem
-- uso: reconstruir `projetos` (com as FKs de episódios, cenas e personagens) traz mais risco que ganho.
DROP TABLE IF EXISTS consumo_voz;
DROP TABLE IF EXISTS consumo_voz_previa;
DELETE FROM provedores WHERE provedor = 'elevenlabs';
