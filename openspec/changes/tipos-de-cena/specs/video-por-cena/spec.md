## MODIFIED Requirements

### Requirement: Duração do clipe da cena
A duração do clipe de vídeo de uma cena `video_ia` SHALL ser a do áudio da voz da cena (`audio.wav`) quando ele existir; sem áudio, SHALL ser a duração de cena do projeto. Em ambos os casos o valor SHALL ficar limitado à faixa do visual do projeto.

#### Scenario: Áudio de 4,2 s (teste automatizado)
- **WHEN** a cena tem `audio.wav` com 4,2 s
- **THEN** o clipe é gerado com 4,2 s

#### Scenario: Áudio fora do intervalo (teste automatizado)
- **WHEN** num projeto `realista` (faixa de 3 a 6 s) o áudio da cena tem 1,5 s ou 9 s
- **THEN** o clipe é gerado com 3 s ou 6 s, respectivamente

#### Scenario: Cena sem áudio (teste automatizado)
- **WHEN** a cena não tem `audio.wav` e o projeto tem duração de cena 5 s
- **THEN** o clipe é gerado com 5 s

## REMOVED Requirements

### Requirement: Geração dos vídeos pendentes
**Reason**: a escolha do job pelo `modo_video` do projeto sai; só cenas `video_ia` têm vídeo (design D1 e D7).
**Migration**: ver "Vídeos pendentes só das cenas de vídeo IA".

### Requirement: Movimento Ken Burns determinístico
**Reason**: a imagem passa a ser animada só no Remotion; o clipe Ken Burns em ffmpeg sai (design D7).
**Migration**: a imagem já é animada com Ken Burns na composição (specs `linha-do-tempo` e `render-remotion`); os `video.mp4` antigos de cenas de imagem são ignorados.

### Requirement: Job de vídeo Ken Burns
**Reason**: o job `render_video` e o `ken_burns.ts` de ffmpeg saem (design D7).
**Migration**: cena `imagem` não gera vídeo; o vídeo de cena existe só para `video_ia`, pelo `render_movimento` (spec `movimento-ia`).

### Requirement: Cancelamento do vídeo
**Reason**: descrevia o cancelamento do processo ffmpeg do `render_video`, que sai.
**Migration**: o cancelamento do vídeo por IA segue "Cancelamento do movimento" na spec `movimento-ia`.

## ADDED Requirements

### Requirement: Vídeos pendentes só das cenas de vídeo IA
O sistema SHALL enfileirar o vídeo apenas das cenas `video_ia` que têm `imagem.png` e não têm `video.mp4` nem foram marcadas como caídas para imagem, e SHALL permitir gerar ou refazer o vídeo de uma cena `video_ia` específica que tenha imagem, com o job `render_movimento` de referência `video:<projeto_id>:cena_<n>`. Cenas `imagem` e `grafico` SHALL NOT ter vídeo de cena.

#### Scenario: Só cenas pendentes (teste automatizado)
- **WHEN** um projeto de 4 cenas `video_ia` tem imagem nas cenas 1, 2 e 3 e vídeo só na 1, e o usuário pede "Gerar vídeos pendentes"
- **THEN** a resposta é 202 com dois jobs `render_movimento`, de referências `video:<id>:cena_2` e `video:<id>:cena_3`

#### Scenario: Nada pendente (teste automatizado)
- **WHEN** nenhuma cena `video_ia` tem imagem sem vídeo
- **THEN** a resposta é 202 com lista de jobs vazia e nenhum job é criado

#### Scenario: Cena de imagem fica de fora (teste automatizado)
- **WHEN** a cena 2 é `imagem`, tem `imagem.png` e não tem `video.mp4`
- **THEN** "Gerar vídeos pendentes" não cria job para ela
