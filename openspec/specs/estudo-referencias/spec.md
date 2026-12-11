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

### Requirement: Perfil do narrador na ficha do vídeo
O estudo de um vídeo com fala SHALL gravar na ficha o perfil do narrador: gênero, idade aparente, altura da voz (Hz), variação da entonação, ritmo de fala (palavras por minuto contando só o tempo de fala), tom (texto em pt-BR escrito pelo modelo), sotaque e as medidas do timbre. Vídeo sem fala transcrita SHALL ficar sem perfil. Sem o medidor de voz, o perfil SHALL trazer só ritmo, tom e sotaque, e o resto da ficha SHALL ser gravado.

#### Scenario: Perfil gravado (teste automatizado)
- **WHEN** o job estuda um vídeo com transcritor, medidor e Ollama simulados, com trechos de fala medindo 118 Hz
- **THEN** a ficha traz o narrador com gênero `masculino`, altura 118, ritmo de fala, tom e as medidas do timbre

#### Scenario: Vídeo sem fala (teste automatizado)
- **WHEN** o vídeo não tem fala transcrita
- **THEN** a ficha é gravada com o narrador nulo

#### Scenario: Medidor ausente (teste automatizado)
- **WHEN** o medidor de voz não está instalado
- **THEN** a ficha é gravada, com o narrador sem gênero, sem altura e sem timbre, e com ritmo de fala e tom

### Requirement: Gênero, idade e sotaque do narrador
O gênero SHALL vir da altura medida: `masculino` abaixo de 155 Hz, `feminino` de 175 a 280 Hz e indefinido fora disso. Quando os trechos medidos divergem demais entre si (mais de uma voz, ou música alta), a altura e o gênero SHALL ficar indefinidos. A idade aparente SHALL ser gravada como `adulto`, marcada como presumida. O sotaque SHALL ser presumido pelo idioma da fala: `brasileiro` em `pt`, `americano` em `en` e nenhum nos demais idiomas.

#### Scenario: Limiares do gênero (teste automatizado)
- **WHEN** a altura medida é 120 Hz, 165 Hz e 210 Hz
- **THEN** o gênero fica `masculino`, indefinido e `feminino`

#### Scenario: Duas vozes no vídeo (teste automatizado)
- **WHEN** os trechos medem 110 Hz, 115 Hz e 220 Hz
- **THEN** a altura e o gênero ficam indefinidos

#### Scenario: Sotaque presumido (teste automatizado)
- **WHEN** a fala é detectada em `en`, em `pt` e em `es`
- **THEN** o sotaque fica `americano`, `brasileiro` e nulo

### Requirement: Medição só de trechos de fala, sem guardar áudio
A voz do narrador SHALL ser medida em até 5 trechos de 10 s tirados dos segmentos de fala e espalhados pelo vídeo. Os áudios dos trechos SHALL ficar só na pasta temporária do estudo e SHALL ser apagados com ela. Da voz do narrador SHALL ficar gravado apenas texto e números.

#### Scenario: Trechos escolhidos (teste automatizado)
- **WHEN** a transcrição tem 40 segmentos de fala ao longo de 10 minutos
- **THEN** são escolhidos 5 trechos de 10 s dentro de segmentos de fala, em pontos diferentes do vídeo

#### Scenario: Nenhum áudio fica (teste automatizado)
- **WHEN** o job de estudo termina com sucesso ou com erro
- **THEN** a pasta temporária fica vazia, sem os trechos de áudio

### Requirement: Perfil do narrador na ficha do canal
A ficha do canal SHALL trazer o perfil resumido do narrador, calculado sem IA a partir das fichas dos vídeos: o gênero da maioria (empate fica indefinido), a mediana da altura dos vídeos desse gênero, as médias da variação e do ritmo de fala, o tom e o sotaque mais frequentes e o número de vídeos considerados. Sem nenhum vídeo com perfil, o perfil do canal SHALL ficar nulo.

#### Scenario: Maioria masculina (teste automatizado)
- **WHEN** três fichas trazem narrador masculino com 110, 120 e 124 Hz e uma traz narradora com 205 Hz
- **THEN** o perfil do canal fica `masculino`, com altura 120 e 3 vídeos considerados

#### Scenario: Canal sem narrador (teste automatizado)
- **WHEN** nenhuma ficha de vídeo tem perfil do narrador
- **THEN** o perfil do narrador do canal fica nulo

### Requirement: Estudar de novo
`POST /api/referencias/:id/estudar` SHALL aceitar `refazer: true`. Nesse caso SHALL enfileirar o estudo de todos os vídeos selecionados, com ou sem ficha, e a ficha nova SHALL substituir a anterior. A linha da referência estudada na Biblioteca SHALL ter o botão "Estudar de novo".

#### Scenario: Refazer pela API (teste automatizado)
- **WHEN** uma referência com 3 vídeos selecionados e já estudados recebe o pedido com `refazer: true`
- **THEN** 3 jobs `estudar_video` são enfileirados; sem `refazer`, nenhum

#### Scenario: Botão na Biblioteca (teste automatizado)
- **WHEN** o usuário clica em "Estudar de novo" numa referência estudada
- **THEN** a API de estudo é chamada com `refazer: true` e a linha mostra o progresso

### Requirement: Narrador nas fichas da Biblioteca
A ficha do vídeo e a ficha do canal na Biblioteca SHALL mostrar o narrador: gênero, idade aparente com a marca "presumida", altura em Hz, ritmo de fala, tom e sotaque com a marca "presumido". Valor indefinido SHALL aparecer como "não medido". Ficha sem perfil SHALL mostrar "Narrador não medido".

#### Scenario: Ficha com narrador (teste automatizado)
- **WHEN** a ficha do canal traz narrador `masculino`, 120 Hz, 152 palavras por minuto e sotaque `brasileiro`
- **THEN** a tela mostra "Masculino", "Adulto (presumida)", "120 Hz", "152 palavras por minuto" e "Brasileiro (presumido)"

#### Scenario: Ficha antiga (teste automatizado)
- **WHEN** a ficha não tem perfil do narrador
- **THEN** a tela mostra "Narrador não medido"

#### Scenario: Perfil plausível na tela (verificação na tela)
- **WHEN** o usuário clica em "Estudar de novo" num canal de narrador masculino e noutro de narradora
- **THEN** as fichas mostram o gênero certo de cada um e altura, ritmo e tom plausíveis
