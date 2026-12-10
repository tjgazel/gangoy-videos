-- modelo-padrao · 3.1 (D9a): o modelo de IA passa a ser do sistema (config `ollama_modelo`), não da série.
-- Preserva os dados do banco em uso: tira a coluna e apaga as chaves antigas de modelo.
ALTER TABLE projetos DROP COLUMN modelo;
DELETE FROM config WHERE chave IN ('ollama_modelo_texto', 'ollama_modelo_visao');
