## MODIFIED Requirements

### Requirement: Exportação de MP4 final
O sistema SHALL executar um job `exportar` na fila que, para cada cena na
ordem das cenas, mesclar o `video.mp4` da cena com o `audio.wav` da mesma cena
quando presente, e costurar os clipes resultantes usando ffmpeg, e SHALL
gravar o arquivo `video_final.mp4` em `projetos/<alias>/`. A duração de cada cena
mesclada SHALL ser definida pelo vídeo: áudio maior que o clipe SHALL ser cortado
no fim do clipe e clipe maior que o áudio SHALL receber silêncio até o fim. O job
SHALL ser executado somente quando todas as cenas do projeto tenham `video.mp4`
presente. O ffmpeg SHALL ser chamado diretamente pelo Node (`execFile`, sem shell),
com o binário detectado pelo painel Ferramentas, sem passar pelo Python embutido.
#### Scenario: Exportação com todos os clipes (F2, teste automatizado)
- **WHEN** um job `exportar` é executado com todos os `video.mp4` presentes no workspace
- **THEN** o arquivo `projetos/<alias>/video_final.mp4` é criado com todos os clipes
  na ordem das cenas

#### Scenario: Exportação com todos os clipes e áudio (F4, teste automatizado)
- **WHEN** um job `exportar` é executado com `video.mp4` e `audio.wav`
  presentes em todas as cenas
- **THEN** o arquivo `projetos/<alias>/video_final.mp4` é criado com cada cena
  mesclando seu vídeo com seu áudio, na ordem das cenas

#### Scenario: Cena sem vídeo (F2, teste automatizado)
- **WHEN** o usuário aciona "Exportar MP4" com cenas ainda sem `video.mp4`
- **THEN** a UI exibe mensagem em pt-BR indicando quais cenas faltam e o job
  NÃO é enfileirado

#### Scenario: Cena sem áudio (F4, teste automatizado)
- **WHEN** um job `exportar` é executado e ao menos uma cena não tem
  `audio.wav`
- **THEN** o arquivo final é criado, essa cena sai sem áudio e o job não falha

#### Scenario: Áudio maior que o clipe (F4, teste automatizado)
- **WHEN** o `audio.wav` de uma cena é mais longo que o `video.mp4` da mesma cena
- **THEN** o áudio é cortado no fim do clipe e a duração da cena no arquivo
  final é a do vídeo

#### Scenario: Cena sem vídeo (F4, teste automatizado)
- **WHEN** um job `exportar` é executado e ao menos uma cena não tem
  `video.mp4`
- **THEN** a UI exibe mensagem em pt-BR indicando quais cenas faltam e o job
  NÃO é enfileirado

#### Scenario: ffmpeg ausente vira erro em pt-BR (teste automatizado)
- **WHEN** o job `exportar` roda com o executor padrão e o painel Ferramentas não detecta o ffmpeg
- **THEN** o job falha com mensagem e sugestão em pt-BR que apontam o painel Ferramentas, sem chamar o Python embutido
