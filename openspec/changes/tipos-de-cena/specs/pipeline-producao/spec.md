## ADDED Requirements

### Requirement: Etapa render contada pelo visual da cena
A etapa `render` da pipeline do projeto SHALL contar como `feitas` o número de cenas com o visual pronto pelo tipo e como `total` o número de cenas: cena `grafico` com gráfico válido, cena `imagem` com `imagem.png` e cena `video_ia` com `video.mp4` ou, quando caiu para imagem, com `imagem.png`. A etapa SHALL ficar `pronta` somente quando todas as cenas estão feitas. Uma cena `video_ia` só com imagem, sem ter caído para imagem, SHALL NOT contar como feita.

#### Scenario: Só imagens (teste automatizado)
- **WHEN** as 3 cenas são `video_ia`, todas têm `imagem.png`, nenhuma tem `video.mp4` e nenhuma caiu para imagem
- **THEN** a etapa `render` vem com `feitas: 0`, `total: 3` e estado diferente de `pronta`

#### Scenario: Todos os visuais (teste automatizado)
- **WHEN** a cena 1 é `grafico` válido, a 2 é `imagem` com `imagem.png` e a 3 é `video_ia` com `video.mp4`
- **THEN** a etapa `render` vem `pronta` com `feitas: 3` e `total: 3`

## REMOVED Requirements

### Requirement: Etapa render contada por vídeo
**Reason**: cena de imagem não tem mais `video.mp4` e cena de gráfico não tem mídia (design D2 e D7).
**Migration**: a contagem passa a ser pelo tipo da cena, em "Etapa render contada pelo visual da cena".
