# Spec Delta

## Purpose
Passa a exportação a gerar um vídeo por episódio, em vez de um único vídeo gigante.

## MODIFIED Requirements

### Requirement: Exportação de MP4 final
O sistema SHALL executar um job `exportar` na fila que, para cada episódio (grupos de
cenas pelo campo `episodio`), costura os clipes na ordem das cenas mesclando o
`video.mp4` com o `audio.wav` da cena quando presente, usando ffmpeg, e SHALL gravar um
arquivo `projetos/<alias>/episodio_<n>.mp4` por episódio. A duração de cada cena mesclada
SHALL ser a do vídeo (áudio maior é cortado; clipe maior recebe silêncio). O job SHALL
rodar somente quando todos os episódios tenham todos os `video.mp4` presentes.

#### Scenario: Exportação por episódio (F5, teste automatizado)
- **WHEN** um job `exportar` é executado com um projeto de 2 episódios e todos os `video.mp4` presentes
- **THEN** são criados `episodio_1.mp4` e `episodio_2.mp4`, cada um com os clipes do seu episódio na ordem

#### Scenario: Episódio sem vídeo (F5, teste automatizado)
- **WHEN** o usuário aciona a exportação com um episódio ainda sem `video.mp4`
- **THEN** a UI indica em pt-BR qual episódio falta e o job NÃO é enfileirado
