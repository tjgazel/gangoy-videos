## MODIFIED Requirements

### Requirement: Exportação de MP4 final
O sistema SHALL executar um job `exportar` na fila que, para cada cena na
ordem das cenas, mesclar o `video.mp4` da cena com o `audio.wav` da mesma cena
quando presente, e costurar os clipes resultantes usando ffmpeg, e SHALL
gravar o arquivo `video_final.mp4` em `projetos/<alias>/`. A duração de cada cena
mesclada SHALL ser definida pelo vídeo: áudio maior que o clipe SHALL ser cortado
no fim do clipe e clipe maior que o áudio SHALL receber silêncio até o fim. O job
SHALL ser enfileirado somente quando todas as cenas do projeto tenham `video.mp4`
presente e toda cena com texto falado não vazio tenha `audio.wav` presente, em
qualquer modo de voz; caso contrário o pedido SHALL ser recusado com erro 422 no
formato `{ erro, sugestao, problemas }`, com um item em `problemas` por arquivo faltante.
Cena com texto falado vazio SHALL sair com silêncio. A transição entre cenas SHALL
ser um corte simples.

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
- **WHEN** o usuário aciona "Exportar" com cenas ainda sem `video.mp4`
- **THEN** a resposta é 422 com mensagem em pt-BR, `problemas` cita cada cena sem
  vídeo e o job NÃO é enfileirado

#### Scenario: Cena com fala e sem áudio (change 6, teste automatizado)
- **WHEN** o usuário aciona "Exportar" e uma cena com texto falado não tem `audio.wav`
- **THEN** a resposta é 422, `problemas` cita essa cena com a falta do áudio e o job
  NÃO é enfileirado

#### Scenario: Cena sem áudio (F4, teste automatizado)
- **WHEN** um job `exportar` é executado e uma cena com texto falado vazio não tem
  `audio.wav`
- **THEN** o arquivo final é criado, essa cena sai com silêncio e o job não falha

#### Scenario: Cena sem vídeo (F4, teste automatizado)
- **WHEN** a pré-validação do export encontra ao menos uma cena sem `video.mp4`
- **THEN** o pedido é recusado com 422, `problemas` indica quais cenas faltam e o job
  NÃO é enfileirado

#### Scenario: Áudio maior que o clipe (F4, teste automatizado)
- **WHEN** o `audio.wav` de uma cena é mais longo que o `video.mp4` da mesma cena
- **THEN** o áudio é cortado no fim do clipe e a duração da cena no arquivo
  final é a do vídeo

#### Scenario: Export real com ffmpeg (change 6, teste automatizado)
- **WHEN** o ffmpeg real está disponível e o export roda sobre 2 clipes curtos com áudio
- **THEN** `video_final.mp4` tem faixa de vídeo e de áudio e duração igual à soma dos
  clipes (tolerância de 0,2 s); sem ffmpeg o teste é pulado

#### Scenario: ffmpeg ausente vira erro em pt-BR (teste automatizado)
- **WHEN** o job `exportar` roda com o executor padrão e o painel Ferramentas não detecta o ffmpeg
- **THEN** o job falha com mensagem e sugestão em pt-BR que apontam o painel Ferramentas, sem chamar o Python embutido

### Requirement: Progresso da exportação
O sistema SHALL reportar o progresso do job `exportar` via SSE, com status
"pendente", "executando" ou "concluido"/"erro", porcentagem e etapa em pt-BR
(uma etapa por cena mesclada e uma para a costura).

#### Scenario: Progresso da exportação (F2, verificação na tela)
- **WHEN** o usuário aciona "Exportar" na etapa Montagem
- **THEN** o botão mostra o progresso do job enquanto ele executa e,
  ao concluir, o caminho `projetos/<alias>/video_final.mp4` e o tamanho do
  arquivo são exibidos

#### Scenario: Progresso por cena (teste automatizado)
- **WHEN** o job `exportar` processa um projeto de 2 cenas com ffmpeg falso
- **THEN** o barramento recebe etapas "Cena 1 de 2", "Cena 2 de 2" e "Juntando clipes" com progresso crescente, e o job conclui com 100

#### Scenario: Progresso por etapa (change 6, teste automatizado)
- **WHEN** um job `exportar` de 3 cenas é executado com ffmpeg fake
- **THEN** o progresso reportado cresce a cada cena mesclada e chega a 100 na conclusão

## ADDED Requirements

### Requirement: Lista do concat portável
A lista de clipes usada na costura SHALL ter uma linha por cena, separada só por `\n`,
com caminhos relativos usando `/`.

#### Scenario: Lista sem CRLF (change 6, teste automatizado)
- **WHEN** o export de 3 cenas grava a lista de clipes
- **THEN** o arquivo não contém `\r` e tem exatamente 3 linhas `file 'cena_N/completo.mp4'` na ordem

### Requirement: Metadados do vídeo final
Ao concluir, o export SHALL gravar ao lado de `video_final.mp4` os metadados
`duracao_s`, `tamanho_bytes` e `criado_em` (ISO 8601), devolvidos pela API de montagem.

#### Scenario: Metadados gravados (change 6, teste automatizado)
- **WHEN** um job `exportar` conclui com ffmpeg e sonda de duração fakes
- **THEN** os metadados trazem a duração sondada, o tamanho do arquivo e a data de criação

### Requirement: Estado da montagem
`GET /api/projetos/:id/montagem` SHALL devolver, por cena, a presença do clipe, a duração,
a presença e a exigência de áudio e a URL da miniatura, e o estado do vídeo final:
presente, caminho, metadados e `desatualizado`.

#### Scenario: Final desatualizado (change 6, teste automatizado)
- **WHEN** um `video.mp4` ou `audio.wav` de cena é mais novo que `video_final.mp4`
- **THEN** a resposta traz `final.desatualizado = true`

#### Scenario: Projeto inexistente (change 6, teste automatizado)
- **WHEN** a rota é chamada com um id que não existe
- **THEN** a resposta é 404 no formato `{ erro }` em pt-BR
