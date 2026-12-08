# export-video Specification

## Purpose
Stitch de todos os clipes de cena em um único MP4 via ffmpeg chamado pelo Node (`execFile`, sem shell),
como job na fila com status via SSE, salvo no workspace.

## Requirements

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

### Requirement: Exportação por episódio
Com mais de um episódio, o job `exportar` SHALL costurar só as cenas do episódio pedido, em ordem, com as mesmas regras de áudio, silêncio e corte da exportação existente. O resultado SHALL ser gravado em `projetos/<alias>/video_final_ep<n>.mp4`, com os metadados em `video_final_ep<n>.json`, e a `referencia` do job SHALL ser `export:<projeto_id>:ep_<n>`. Projeto com um episódio só SHALL manter `video_final.mp4` e a `referencia` `export:<projeto_id>:final`.

#### Scenario: Dois episódios, dois arquivos (teste automatizado)
- **WHEN** um projeto com os episódios 1 (cenas 1 e 2) e 2 (cena 3) exporta o episódio 2
- **THEN** só `video_final_ep2.mp4` é criado, com o clipe da cena 3, e o job tem a referência `export:<id>:ep_2`

#### Scenario: Um episódio só (teste automatizado)
- **WHEN** um projeto sem plano de episódios exporta sem `episodio`
- **THEN** o resultado é `video_final.mp4`, como antes desta change

### Requirement: Pedido e estado da exportação por episódio
`POST /api/exportar/:id` SHALL aceitar `{ episodio }`:
- a validação de arquivos faltantes (422 com `problemas`) SHALL olhar só as cenas do episódio;
- sem `episodio`, num projeto com vários episódios, SHALL responder 422 pedindo o episódio.

`GET /api/projetos/:id/montagem` SHALL devolver `episodios[]` com `numero`, `titulo`, `cenas`, `duracao_s` e `final` (url, existe, desatualizado) de cada episódio.

#### Scenario: Episódio incompleto (teste automatizado)
- **WHEN** falta o `video.mp4` de uma cena do episódio 1 e o pedido é para o episódio 2, que está completo
- **THEN** o episódio 2 é enfileirado; o pedido para o episódio 1 dá 422 citando só a cena faltante dele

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
