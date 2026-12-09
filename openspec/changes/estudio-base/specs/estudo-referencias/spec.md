## MODIFIED Requirements

### Requirement: Tela Referências
O destino "Descobrir" da barra lateral SHALL abrir a biblioteca de referências (`/descobrir`), com a lista de canais (nome, idioma, número de vídeos estudados e estado), o campo para colar o link, o envio de arquivo e, por canal, a seleção editável dos vídeos, o botão "Estudar", o progresso dos jobs, a ficha do canal e as fichas dos vídeos com os quadros guardados. Cada referência SHALL mostrar os canais do app vinculados a ela. `DELETE /api/referencias/:id` SHALL apagar a referência, as fichas, os quadros e os vínculos com canais.

#### Scenario: Estudar pela tela (teste automatizado)
- **WHEN** o usuário cola um link de canal, ajusta a seleção e clica em "Estudar"
- **THEN** a API de cadastro, a de seleção e a de estudo são chamadas em ordem, e a linha do canal mostra o progresso

#### Scenario: Ficha na tela (verificação na tela)
- **WHEN** o usuário estuda um canal dark real em português e outro em inglês
- **THEN** as fichas aparecem em pt-BR, com quadros que batem com o estilo descrito e números de ritmo plausíveis

#### Scenario: Canais vinculados na referência (teste automatizado)
- **WHEN** a referência está vinculada ao canal "Gangoy Mistérios"
- **THEN** a linha da referência em Descobrir mostra o nome do canal
