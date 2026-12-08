-- F3 · T-3.4 · Correlação do job à cena do projeto (spec voz-tts —
-- "Todas as cenas enfileiradas"): referencia 'voz:<projeto_id>:cena_<ordem>'
-- no job `sintetizar_voz`, para o estado por cena (GET /api/voz/:id/estado)
-- encontrar o último job de cada cena e o SSE `job_atualizado` carregar o
-- vínculo. TEXT NULL: os demais nomes de job (render, enredo, …) não usam.
ALTER TABLE jobs ADD COLUMN referencia TEXT;
