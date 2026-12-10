## ADDED Requirements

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

## MODIFIED Requirements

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
