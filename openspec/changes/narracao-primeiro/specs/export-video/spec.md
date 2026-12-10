# Spec Delta

## ADDED Requirements

### Requirement: Exportação pelo render da linha do tempo
O job `exportar` SHALL renderizar a linha do tempo do episódio (cenas, narração e legenda queimada), normalizar o volume e gravar o MP4 final em `projetos/<alias>/`. O pedido SHALL ser recusado com 422 `{ erro, sugestao, problemas }`, sem enfileirar, quando o episódio não tiver linha do tempo, ela estiver desatualizada ou faltar um arquivo citado nela. A transição entre cenas SHALL ser um corte simples.

#### Scenario: Exportação com linha do tempo completa (teste automatizado)
- **WHEN** um job `exportar` é executado com a linha do tempo montada e o renderizador e o ffmpeg fakes
- **THEN** o renderizador recebe a linha do tempo do episódio e o arquivo `projetos/<alias>/video_final.mp4` é criado

#### Scenario: Sem linha do tempo (teste automatizado)
- **WHEN** o usuário aciona "Exportar" num episódio sem linha do tempo
- **THEN** a resposta é 422 com mensagem em pt-BR pedindo para montar a linha do tempo e o job NÃO é enfileirado

#### Scenario: Linha do tempo desatualizada (teste automatizado)
- **WHEN** o usuário aciona "Exportar" e a voz de uma cena mudou depois da montagem
- **THEN** a resposta é 422, `problemas` cita a linha do tempo desatualizada e o job NÃO é enfileirado

#### Scenario: Arquivo citado faltando (teste automatizado)
- **WHEN** o `audio.wav` de uma cena citada na linha do tempo foi apagado
- **THEN** a resposta é 422 e `problemas` cita a cena e o arquivo

#### Scenario: ffmpeg ausente na normalização (teste automatizado)
- **WHEN** o job `exportar` chega à normalização e o painel Ferramentas não detecta o ffmpeg
- **THEN** o job falha com mensagem e sugestão em pt-BR que apontam o painel Ferramentas

### Requirement: Progresso do render
O sistema SHALL reportar o progresso do job `exportar` via SSE, com status, porcentagem e etapa em pt-BR: "Renderizando" (pelos quadros renderizados), "Ajustando o volume" e "Gravando legendas".

#### Scenario: Progresso por etapa do render (teste automatizado)
- **WHEN** o job `exportar` roda com um renderizador fake que reporta 50% e 100% dos quadros
- **THEN** o barramento recebe "Renderizando", "Ajustando o volume" e "Gravando legendas" com progresso crescente, e o job conclui com 100

#### Scenario: Progresso no Estúdio (verificação na tela)
- **WHEN** o usuário aciona "Exportar episódio" no Estúdio
- **THEN** o botão mostra a etapa e a porcentagem e, ao concluir, aparecem o player do final, o caminho e o tamanho do arquivo

### Requirement: Legenda e áudio ao lado do final
Ao exportar, o job SHALL gravar ao lado do vídeo final, com o mesmo nome-base, `.srt` e `.vtt` em UTF-8 e o áudio normalizado em `.m4a`. Cada bloco da trilha `legenda` SHALL virar uma legenda, do início da primeira palavra ao fim da última. O MP4 SHALL não ter faixa de legenda embutida, porque a legenda já está queimada.

#### Scenario: Tempos da legenda pela fala (teste automatizado)
- **WHEN** a trilha `legenda` tem um bloco com palavras de 4,10 s a 5,35 s
- **THEN** o `.srt` tem uma legenda de 00:00:04,100 a 00:00:05,350 com o texto do bloco, e o `.vtt` os mesmos tempos

#### Scenario: Arquivos ao lado do vídeo do episódio (teste automatizado)
- **WHEN** o episódio 2 de um projeto com episódios é exportado com renderizador e ffmpeg fakes
- **THEN** o ffmpeg não recebe faixa `mov_text`, e ficam gravados `video_final_ep2.srt`, `.vtt` e `.m4a`

## MODIFIED Requirements

### Requirement: Metadados do vídeo final
Ao concluir, o export SHALL gravar ao lado de `video_final.mp4` os metadados
`duracao_s`, `tamanho_bytes`, `criado_em` (ISO 8601) e `lufs` (loudness integrada medida), devolvidos pela API de montagem.

#### Scenario: Metadados gravados (change 6, teste automatizado)
- **WHEN** um job `exportar` conclui com renderizador, ffmpeg e sonda de duração fakes
- **THEN** os metadados trazem a duração sondada, o tamanho do arquivo, a data de criação e a loudness medida

### Requirement: Estado da montagem
`GET /api/projetos/:id/montagem` SHALL devolver, por cena, a presença do clipe, a duração,
a presença e a exigência de áudio e a URL da miniatura, e o estado do vídeo final:
presente, caminho, metadados e `desatualizado` (a linha do tempo do episódio é mais nova que o final).

#### Scenario: Final desatualizado (change 6, teste automatizado)
- **WHEN** a linha do tempo do episódio foi gravada (montada ou ajustada) depois de `video_final.mp4`
- **THEN** a resposta traz `final.desatualizado = true`

#### Scenario: Projeto inexistente (change 6, teste automatizado)
- **WHEN** a rota é chamada com um id que não existe
- **THEN** a resposta é 404 no formato `{ erro }` em pt-BR

### Requirement: Exportação por episódio
Com mais de um episódio, o job `exportar` SHALL renderizar só a linha do tempo do episódio pedido, com as mesmas regras da exportação existente. O resultado SHALL ser gravado em `projetos/<alias>/video_final_ep<n>.mp4`, com os metadados em `video_final_ep<n>.json`, e a `referencia` do job SHALL ser `export:<projeto_id>:ep_<n>`. Projeto com um episódio só SHALL manter `video_final.mp4` e a `referencia` `export:<projeto_id>:final`.

#### Scenario: Dois episódios, dois arquivos (teste automatizado)
- **WHEN** um projeto com os episódios 1 e 2, ambos com linha do tempo, exporta o episódio 2
- **THEN** só `video_final_ep2.mp4` é criado, a partir da linha do tempo do episódio 2, e o job tem a referência `export:<id>:ep_2`

#### Scenario: Um episódio só (teste automatizado)
- **WHEN** um projeto sem plano de episódios exporta sem `episodio`
- **THEN** o resultado é `video_final.mp4`, como antes desta change

### Requirement: Pedido e estado da exportação por episódio
`POST /api/exportar/:id` SHALL aceitar `{ episodio }`:
- a validação (422 com `problemas`) SHALL olhar só a linha do tempo e os arquivos do episódio;
- sem `episodio`, num projeto com vários episódios, SHALL responder 422 pedindo o episódio.

`GET /api/projetos/:id/montagem` SHALL devolver `episodios[]` com `numero`, `titulo`, `cenas`, `duracao_s` e `final` (url, existe, desatualizado) de cada episódio.

#### Scenario: Episódio incompleto (teste automatizado)
- **WHEN** o episódio 1 não tem linha do tempo e o pedido é para o episódio 2, que tem linha do tempo completa
- **THEN** o episódio 2 é enfileirado; o pedido para o episódio 1 dá 422 citando a falta da linha do tempo

## REMOVED Requirements

### Requirement: Exportação de MP4 final
**Reason**: A costura de clipes com o concat do ffmpeg (duração pelo vídeo, áudio cortado no fim do clipe) é substituída pelo render da linha do tempo, onde a fala define a duração de cada cena.
**Migration**: Ver "Exportação pelo render da linha do tempo"; episódios antigos precisam de "Montar linha do tempo" antes de exportar.

### Requirement: Progresso da exportação
**Reason**: Não há mais uma etapa por cena mesclada nem a costura; o progresso vem dos quadros do render.
**Migration**: Ver "Progresso do render".

### Requirement: Legenda e áudio separados
**Reason**: A legenda passa a ser queimada e cronometrada pelas palavras; some a faixa `mov_text` e a divisão do tempo pelo tamanho do texto.
**Migration**: Ver "Legenda e áudio ao lado do final"; os arquivos `.srt`, `.vtt` e `.m4a` continuam com o mesmo nome.

### Requirement: Lista do concat portável
**Reason**: O export não costura mais clipes com o concat demuxer do ffmpeg; o vídeo sai inteiro do render da linha do tempo.
**Migration**: Nenhuma; a ordem das cenas fica na trilha `cenas` da linha do tempo.
