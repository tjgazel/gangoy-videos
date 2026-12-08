-- F0 · T-9 · Migração adiada da T-7: tabela `config` (tema, workspace, primeiro uso).
-- `abrir_banco` já a cria; este arquivo documenta a estrutura e a registra no
-- padrão de migrações (idempotente — sem efeito colateral se já existir).
CREATE TABLE IF NOT EXISTS config (
  chave TEXT PRIMARY KEY NOT NULL,
  valor TEXT NOT NULL
);
