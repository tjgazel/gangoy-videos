# Spec Delta

## Purpose

Gera o clipe de vídeo de cada cena a partir da imagem já renderizada, no modo Ken Burns
(zoom e pan com ffmpeg, sem modelo de vídeo), com duração, progresso e cancelamento.

## ADDED Requirements

### Requirement: Movimento Ken Burns determinístico
O sistema SHALL montar o clipe de uma cena com um único movimento entre zoom-in, zoom-out, pan
à esquerda e pan à direita, escolhido de forma determinística pelo seed da cena. O clipe SHALL
ter a resolução do projeto (720p ou 1080p), 24 fps, H.264 e `yuv420p`, sem tremor perceptível
no movimento.

#### Scenario: Mesmo seed, mesmo movimento (teste automatizado)
- **WHEN** os argumentos do ffmpeg são montados duas vezes com a mesma imagem, duração e seed
- **THEN** os dois resultados são idênticos e usam o mesmo movimento

#### Scenario: Seeds diferentes cobrem os quatro movimentos (teste automatizado)
- **WHEN** os argumentos são montados para um conjunto de seeds variados
- **THEN** os quatro movimentos aparecem e os argumentos sempre incluem `zoompan`, uma escala
  maior antes dele, `-pix_fmt yuv420p`, `libx264`, 24 fps e o número de frames da duração

### Requirement: Duração do clipe da cena
A duração do clipe SHALL ser a do áudio da voz da cena (`audio.wav`) quando ele existir; sem
áudio, SHALL ser a duração de cena do projeto. Em ambos os casos o valor SHALL ficar limitado
ao intervalo de 3 a 6 segundos.

#### Scenario: Áudio de 4,2 s (teste automatizado)
- **WHEN** a cena tem `audio.wav` com 4,2 s
- **THEN** o clipe é gerado com 4,2 s

#### Scenario: Áudio fora do intervalo (teste automatizado)
- **WHEN** o áudio da cena tem 1,5 s ou 9 s
- **THEN** o clipe é gerado com 3 s ou 6 s, respectivamente

#### Scenario: Cena sem áudio (teste automatizado)
- **WHEN** a cena não tem `audio.wav` e o projeto tem duração de cena 5 s
- **THEN** o clipe é gerado com 5 s

### Requirement: Job de vídeo Ken Burns
O job de vídeo de uma cena no modo `ken_burns` SHALL executar o ffmpeg do app sobre
`imagem.png` e gravar `video.mp4` na pasta da cena, com referência `video:<projeto_id>:cena_<n>`,
progresso de 0 a 100 e mensagem de erro em pt-BR com sugestão quando falhar.

#### Scenario: Clipe gerado com progresso (teste automatizado)
- **WHEN** o job roda com um ffmpeg fake que emite linhas de progresso
- **THEN** o progresso do job sobe até 100, o job conclui e `video.mp4` existe na pasta da cena

#### Scenario: Cena sem imagem (teste automatizado)
- **WHEN** o job roda e `imagem.png` da cena não existe
- **THEN** o job termina em erro pedindo que a imagem seja gerada primeiro

#### Scenario: ffmpeg ausente (teste automatizado)
- **WHEN** o job roda e o ffmpeg do app não é encontrado
- **THEN** o job termina em erro com sugestão de instalar o ffmpeg pelo painel Ferramentas

#### Scenario: Clipe real de 1 s (teste automatizado)
- **WHEN** o ffmpeg real está instalado e o job gera um clipe de 1 s de uma PNG pequena
- **THEN** `video.mp4` existe e tem cerca de 24 frames (teste pulado sem ffmpeg)

### Requirement: Cancelamento do vídeo
Cancelar um job de vídeo em execução SHALL encerrar o processo do ffmpeg e SHALL NOT deixar
`video.mp4` parcial na pasta da cena.

#### Scenario: Cancelar no meio (teste automatizado)
- **WHEN** o job é cancelado enquanto o processo do ffmpeg roda
- **THEN** o processo é encerrado, o job fica cancelado e não existe `video.mp4` na pasta da cena

### Requirement: Geração dos vídeos pendentes
O sistema SHALL enfileirar o vídeo apenas das cenas que têm `imagem.png` e não têm `video.mp4`,
e SHALL permitir gerar ou refazer o vídeo de uma cena específica que tenha imagem.

#### Scenario: Só cenas pendentes (teste automatizado)
- **WHEN** um projeto de 4 cenas tem imagem nas cenas 1, 2 e 3 e vídeo só na 1, e o usuário
  pede "Gerar vídeos pendentes"
- **THEN** a resposta é 202 com dois jobs, de referências `video:<id>:cena_2` e `video:<id>:cena_3`

#### Scenario: Nada pendente (teste automatizado)
- **WHEN** nenhuma cena tem imagem sem vídeo
- **THEN** a resposta é 202 com lista de jobs vazia e nenhum job é criado

#### Scenario: Modo movimento ainda indisponível (teste automatizado)
- **WHEN** o projeto está com `modo_video: "movimento"` e o vídeo de uma cena é pedido
- **THEN** a resposta é 422 com mensagem em pt-BR dizendo que o modo chega em breve e sugerindo
  o modo Ken Burns
