-- narracao-primeiro · 3.3 · D2 · Tempo por palavra da fala da cena. `voz_palavras` é o JSON
-- [{"texto", "inicio", "fim"}] (grafia do roteiro, tempos em segundos); `voz_palavras_assinatura`
-- é a `assinatura_voz` do áudio transcrito (palavras de outra assinatura estão desatualizadas).
ALTER TABLE cenas ADD COLUMN voz_palavras TEXT;
ALTER TABLE cenas ADD COLUMN voz_palavras_assinatura TEXT;
