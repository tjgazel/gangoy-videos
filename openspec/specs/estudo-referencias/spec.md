# estudo-referencias Specification

## Purpose
Estudo local de canais e vídeos de referência (transcrição, ritmo, estrutura, tom e visual), consultado na tela Descobrir e vinculado aos canais.

## Requirements

### Requirement: Cadastro da referência
`POST /api/referencias` SHALL aceitar `{ url }` de um canal (`/@nome`, `/channel/`, `/c/`) ou de um vídeo do YouTube, ou um arquivo de vídeo local enviado cru (`.mp4`, `.mkv`, `.webm`, `.mov`, até 4 GB). Um vídeo avulso ou arquivo SHALL virar um canal com 1 vídeo. A URL SHALL ser normalizada, e repetir um canal já cadastrado SHALL devolver o existente, sem duplicar. Link que não é do YouTube SHALL ser recusado com 400.

#### Scenario: Canal novo (teste automatizado)
- **WHEN** `POST /api/referencias` recebe `https://www.youtube.com/@CanalX/videos`
- **THEN** a resposta traz uma referência do tipo canal com a URL `https://www.youtube.com/@CanalX` e estado `listando`

#### Scenario: Canal repetido (teste automatizado)
- **WHEN** o mesmo canal é enviado de novo com outra forma da URL
- **THEN** a resposta devolve a mesma referência e o total de referências não muda

#### Scenario: Link inválido (teste automatizado)
- **WHEN** a URL é `https://vimeo.com/123`
- **THEN** a resposta é 400 com "Use o link de um canal ou de um vídeo do YouTube."

### Requirement: Seleção dos vídeos do canal
Ao cadastrar um canal, o app SHALL listar os vídeos com `yt-dlp` (sem login nem cookies), ignorar shorts e lives, e pré-selecionar 5: os 3 com maior razão views/média entre os publicados nos últimos 12 meses e os 2 mais recentes ainda não escolhidos. Com menos de 5 vídeos, SHALL selecionar todos. `PUT /api/referencias/:id/selecao` SHALL trocar a seleção (de 1 a 10 vídeos) antes do estudo.

#### Scenario: Pré-seleção (teste automatizado)
- **WHEN** a listagem devolve 20 vídeos longos, 4 shorts e views conhecidas
- **THEN** ficam marcados os 3 de maior razão views/média do último ano e os 2 mais recentes restantes, e nenhum short

#### Scenario: Seleção fora do limite (teste automatizado)
- **WHEN** o `PUT` da seleção recebe 11 vídeos ou nenhum
- **THEN** a resposta é 400 e a seleção anterior fica

### Requirement: Estudo de um vídeo
`POST /api/referencias/:id/estudar` SHALL enfileirar um job `estudar_video` por vídeo selecionado sem ficha. O job SHALL baixar o vídeo em até 720p, medir montagem, fala, visual e som (detalhes no design) e gravar a ficha do vídeo em pt-BR, com os medidos, os descritos, 5 lições e "como reproduzir no gangoy". Sem transcritor, a fala SHALL ficar "não medida" e o resto da ficha SHALL ser gravado.

#### Scenario: Ficha gravada (teste automatizado)
- **WHEN** o job estuda um vídeo de teste curto com download, transcritor e Ollama simulados
- **THEN** a ficha traz planos, cortes por minuto, palavras por minuto, LUFS, estilo visual e 5 lições

### Requirement: Limpeza do vídeo estudado
O vídeo e o áudio SHALL ficar só em `referencias/<id>/tmp/` e SHALL ser apagados quando o job termina, com sucesso, erro ou cancelamento. Do vídeo SHALL ficar no máximo 12 quadros JPEG de até 480 px de largura.

#### Scenario: Pasta temporária vazia (teste automatizado)
- **WHEN** um job `estudar_video` termina com sucesso
- **THEN** `referencias/<id>/tmp/` fica vazia e há no máximo 12 quadros de até 480 px

#### Scenario: Falha no meio (teste automatizado)
- **WHEN** a análise visual falha depois do download
- **THEN** o job termina em erro com a mensagem em pt-BR, o vídeo baixado é apagado e o vídeo fica sem ficha

#### Scenario: Retomada (teste automatizado)
- **WHEN** um job `estudar_video` interrompido é retomado
- **THEN** ele baixa de novo e conclui a ficha, sem duplicá-la

### Requirement: Ficha do canal
Quando todos os vídeos selecionados de um canal têm ficha, o app SHALL enfileirar um job `resumir_canal` que gera, pelo LLM local, a ficha do canal em pt-BR: padrão (o que se repete na maioria das fichas), variações, médias dos medidos e lições. Mudar a seleção e estudar de novo SHALL refazer a ficha do canal.

#### Scenario: Canal resumido (teste automatizado)
- **WHEN** as 3 fichas de um canal ficam prontas
- **THEN** um job `resumir_canal` roda e a referência passa a ter a ficha do canal com as médias de cortes por minuto e palavras por minuto das 3

### Requirement: Ferramenta de download
O app SHALL instalar o `yt-dlp` fixado no Python embutido e um runtime de JavaScript suportado por ele, sem pedir administrador, pela mesma instalação de ferramentas. Sem eles, estudar por link SHALL responder 409 "Instale a ferramenta de download de vídeos em Sistema." e o envio de arquivo local SHALL continuar funcionando.

#### Scenario: Ferramenta ausente (teste automatizado)
- **WHEN** o `yt-dlp` não está instalado e o usuário cadastra um canal por link
- **THEN** a resposta é 409 com a mensagem da ferramenta

### Requirement: Tela Referências
O destino "Descobrir" da barra lateral SHALL abrir uma página com as abas "Radar" (`/descobrir/radar`, a padrão) e "Biblioteca" (`/descobrir/biblioteca`). A aba Biblioteca SHALL mostrar a biblioteca de referências, com a lista de canais (nome, idioma, número de vídeos estudados e estado), o campo para colar o link, o envio de arquivo e, por canal, a seleção editável dos vídeos, o botão "Estudar", o progresso dos jobs, a ficha do canal e as fichas dos vídeos com os quadros guardados. Cada referência SHALL mostrar os canais do app vinculados a ela. `/descobrir` e `/referencias` SHALL levar à aba padrão e à Biblioteca, respectivamente. `DELETE /api/referencias/:id` SHALL apagar a referência, as fichas, os quadros e os vínculos com canais.

#### Scenario: Estudar pela tela (teste automatizado)
- **WHEN** o usuário cola um link de canal na aba Biblioteca, ajusta a seleção e clica em "Estudar"
- **THEN** a API de cadastro, a de seleção e a de estudo são chamadas em ordem, e a linha do canal mostra o progresso

#### Scenario: Ficha na tela (verificação na tela)
- **WHEN** o usuário estuda um canal dark real em português e outro em inglês
- **THEN** as fichas aparecem em pt-BR, com quadros que batem com o estilo descrito e números de ritmo plausíveis

#### Scenario: Canais vinculados na referência (teste automatizado)
- **WHEN** a referência está vinculada ao canal "Gangoy Mistérios"
- **THEN** a linha da referência na Biblioteca mostra o nome do canal

#### Scenario: Abas de Descobrir (teste automatizado)
- **WHEN** o usuário abre `/descobrir` e depois clica em "Biblioteca"
- **THEN** a primeira rota mostra a aba Radar, a segunda mostra a biblioteca de referências, e o rail mantém Descobrir ativo nas duas

### Requirement: Estudo automático ao cadastrar
`POST /api/referencias` SHALL aceitar `estudar: true` junto da `url`. Nesse caso, quando a listagem do canal termina, o app SHALL enfileirar o estudo dos vídeos pré-selecionados sem outra ação do usuário. Se a referência já existe, SHALL estudar os selecionados que ainda não têm ficha, sem trocar a seleção. Se a listagem falha, a referência SHALL ficar em `erro` e nada SHALL ser enfileirado.

#### Scenario: Canal novo estudado direto (teste automatizado)
- **WHEN** `POST /api/referencias` recebe a URL de um canal com `estudar: true` e a listagem devolve 20 vídeos longos
- **THEN** ao fim da listagem existem 5 jobs `estudar_video`, um por vídeo pré-selecionado, e a referência está em `estudando`

#### Scenario: Referência já estudada (teste automatizado)
- **WHEN** o mesmo canal, já com as 5 fichas, é enviado de novo com `estudar: true`
- **THEN** a resposta devolve a referência existente e nenhum job é enfileirado

#### Scenario: Listagem falha (teste automatizado)
- **WHEN** o `yt-dlp` simulado falha na listagem de um cadastro com `estudar: true`
- **THEN** a referência fica em `erro` com a mensagem em pt-BR e não há job de estudo
