-- vozes-gratis · 3.3 · D5 · Checagem de pronúncia da cena, gravada pelo job `sintetizar_voz`.
-- `pronuncia_estado`: NULL enquanto a cena não foi checada; `ok`, `revisar` (abaixo do limite)
-- ou `nao_verificada` (sem transcritor ou com erro dele). `pronuncia_semelhanca` vai de 0 a 1;
-- `pronuncia_trecho` é o JSON {"esperado", "ouvido"} do primeiro trecho divergente;
-- `pronuncia_em` em epoch ms.
ALTER TABLE cenas ADD COLUMN pronuncia_estado TEXT CHECK (pronuncia_estado IS NULL OR pronuncia_estado IN ('ok', 'revisar', 'nao_verificada'));
ALTER TABLE cenas ADD COLUMN pronuncia_semelhanca REAL;
ALTER TABLE cenas ADD COLUMN pronuncia_trecho TEXT;
ALTER TABLE cenas ADD COLUMN pronuncia_em INTEGER;
