-- configuracao-provedores · 1.2 · D2 · Configurações dos provedores (ElevenLabs, YouTube).
-- Uma linha por (provedor, campo). Campo secreto guarda o cifrado em base64 (DPAPI),
-- nunca o texto puro; os demais guardam o texto. `atualizado_em` em epoch ms.
CREATE TABLE provedores (
  provedor      TEXT NOT NULL,
  campo         TEXT NOT NULL,
  valor         TEXT NOT NULL,
  secreto       INTEGER NOT NULL CHECK (secreto IN (0, 1)),
  atualizado_em INTEGER NOT NULL,
  PRIMARY KEY (provedor, campo)
);
