-- documento-por-paginas · D11: frases do trecho que ficaram sem narração mesmo depois da nova tentativa.
ALTER TABLE episodios ADD COLUMN frases_faltando INTEGER NOT NULL DEFAULT 0;
