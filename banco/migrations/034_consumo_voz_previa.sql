-- Prévias pagas no consumo: uma linha por prévia de voz concluída (teste de vozes), sem projeto.
-- Só o ElevenLabs grava (créditos = caracteres); entra na cota do mês, que é da conta inteira.
CREATE TABLE consumo_voz_previa (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  provedor   TEXT NOT NULL CHECK (provedor IN ('kokoro', 'eleven')),
  modelo     TEXT NOT NULL,
  caracteres INTEGER NOT NULL CHECK (caracteres >= 0),
  creditos   INTEGER NOT NULL CHECK (creditos >= 0),
  criado_em  INTEGER NOT NULL
);

CREATE INDEX idx_consumo_voz_previa_criado ON consumo_voz_previa (criado_em);
