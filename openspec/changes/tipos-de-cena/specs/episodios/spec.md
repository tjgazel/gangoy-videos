## MODIFIED Requirements

### Requirement: Normalização e nova tentativa na fase 2
Antes de validar a resposta da fase 2, o app SHALL normalizar cada cena:
- `texto_fala` ausente vira "";
- `duracao_s` é arredondada e fica na faixa do visual da série (sem vídeo IA de 3 a 12 s; com vídeo IA de 3 a 6 s, porque o vídeo IA não passa de 6 s), nunca abaixo de `ceil(palavras da fala × 60 / ppm) + 1` (o tempo da fala no ritmo do formato da série, com folga).

#### Scenario: Duração ajustada (teste automatizado)
- **WHEN** numa série em `livro_ilustrado` com `ppm` 150 o fake devolve cenas com `duracao_s` 7, 2 e 4,6, e uma fala de 12 palavras com `duracao_s` 3
- **THEN** as cenas são gravadas com 7, 3, 5 e 6 s, sem erro
