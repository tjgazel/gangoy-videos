# Spec Delta

## MODIFIED Requirements

### Requirement: Movimento Ken Burns determinístico
O sistema SHALL montar o clipe de uma cena com um único movimento entre zoom-in, zoom-out, pan
à esquerda e pan à direita, escolhido de forma determinística pelo seed da cena. O clipe SHALL
ter a resolução do projeto (720p ou 1080p), 24 fps, H.264 e `yuv420p`, sem tremor perceptível
no movimento. A imagem SHALL ser ampliada para 4x a resolução de saída (lanczos) antes do
`zoompan`.

#### Scenario: Mesmo seed, mesmo movimento (teste automatizado)
- **WHEN** os argumentos do ffmpeg são montados duas vezes com a mesma imagem, duração e seed
- **THEN** os dois resultados são idênticos e usam o mesmo movimento

#### Scenario: Seeds diferentes cobrem os quatro movimentos (teste automatizado)
- **WHEN** os argumentos são montados para um conjunto de seeds variados
- **THEN** os quatro movimentos aparecem e os argumentos sempre incluem `zoompan`, uma escala
  maior antes dele, `-pix_fmt yuv420p`, `libx264`, 24 fps e o número de frames da duração

#### Scenario: Ampliação 4x (teste automatizado)
- **WHEN** os argumentos são montados para 1280x720 e para 1920x1080
- **THEN** a escala antes do `zoompan` é 5120x2880 e 7680x4320, com `flags=lanczos`, e o `s=` do `zoompan` é a resolução de saída

#### Scenario: Zoom lento sem tremor (verificação na tela)
- **WHEN** o usuário assiste a um clipe zoom-in de 6 s gerado depois da mudança
- **THEN** o enquadramento avança de forma contínua, sem saltos de pixel visíveis
