ALTER TABLE personagens ADD COLUMN faixa_etaria TEXT CHECK (faixa_etaria IN ('crianca','adulto','idoso'));
