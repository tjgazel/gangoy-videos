# Spec Delta

## ADDED Requirements

### Requirement: Etapa render contada por vídeo
A etapa `render` da pipeline do projeto SHALL contar como `feitas` o número de cenas com
`video.mp4` e como `total` o número de cenas, e SHALL ficar `pronta` somente quando todas as
cenas têm `video.mp4`. Cenas só com imagem SHALL NOT tornar a etapa pronta.

#### Scenario: Só imagens (teste automatizado)
- **WHEN** todas as 3 cenas têm `imagem.png` e nenhuma tem `video.mp4`
- **THEN** a etapa `render` vem com `feitas: 0`, `total: 3` e estado diferente de `pronta`

#### Scenario: Todos os vídeos (teste automatizado)
- **WHEN** as 3 cenas têm `video.mp4`
- **THEN** a etapa `render` vem `pronta` com `feitas: 3` e `total: 3`
