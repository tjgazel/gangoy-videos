-- episodios-e-documento · D9: `episodios.blocos` (JSON dos blocos do documento) e `max_min_episodio` como
-- duração alvo (3 a 10 min, padrão 5). O CHECK 1..30 da 015 continua; só os valores fora de 3..10 voltam a 5.
ALTER TABLE episodios ADD COLUMN blocos TEXT;
UPDATE projetos SET max_min_episodio = 5 WHERE max_min_episodio < 3 OR max_min_episodio > 10;
