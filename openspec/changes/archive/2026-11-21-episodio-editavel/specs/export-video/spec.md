## ADDED Requirements

### Requirement: Legenda e áudio separados
Ao exportar, o job SHALL gravar ao lado do vídeo final, com o mesmo nome-base, a legenda `.srt` e `.vtt` em UTF-8, uma faixa de legenda embutida no MP4 (`mov_text`, idioma `por`) e o áudio do vídeo em `.m4a`. Cada fala SHALL virar legendas dentro do tempo do áudio da cena, a partir do início do clipe dela no vídeo, com até 2 linhas de 42 caracteres e o tempo dividido pelo tamanho do texto. Cenas sem fala não geram legenda.

#### Scenario: Tempos da legenda (teste automatizado)
- **WHEN** um episódio tem a cena 1 com 4 s sem fala e a cena 2 com fala curta e áudio de 2,5 s
- **THEN** o `.srt` tem uma legenda de 00:00:04,000 a 00:00:06,500 com o texto da cena 2, e o `.vtt` os mesmos tempos

#### Scenario: Fala longa dividida (teste automatizado)
- **WHEN** uma fala de 150 caracteres tem áudio de 9 s
- **THEN** ela vira 2 legendas seguidas, cada linha com até 42 caracteres, cobrindo de 0 a 9 s do clipe

#### Scenario: Arquivos ao lado do vídeo (teste automatizado)
- **WHEN** o episódio 2 de um projeto com episódios é exportado com ffmpeg fake
- **THEN** o ffmpeg recebe a legenda como faixa `mov_text` com `language=por`, e ficam gravados `video_final_ep2.srt`, `.vtt` e `.m4a`
