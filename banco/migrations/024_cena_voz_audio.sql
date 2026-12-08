-- episodio-editavel: voz com que o áudio da cena foi gerado (nula até o job de voz concluir).
ALTER TABLE cenas ADD COLUMN voz_audio TEXT;
