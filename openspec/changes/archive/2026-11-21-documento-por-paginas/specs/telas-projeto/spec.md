## MODIFIED Requirements

### Requirement: Criação com documento
Ao criar, o app SHALL criar o projeto com `seguir_documento`, enviar o documento com o intervalo de páginas (quando houver), criar as sementes e enfileirar o enredo. Se o envio do documento falhar, o wizard SHALL mostrar o erro e a sugestão e SHALL NOT enfileirar o enredo. O projeto já criado SHALL ficar na lista, para o usuário tentar de novo.

#### Scenario: Wizard com documento (teste automatizado)
- **WHEN** o usuário escolhe um `.md`, define 7 minutos e clica em "Criar"
- **THEN** o projeto é criado com `max_min_episodio` 7, o documento é enviado antes de enfileirar o enredo e a rota passa a ser `/projetos/:id/roteiro`

#### Scenario: Documento recusado (teste automatizado)
- **WHEN** o envio do documento responde 422
- **THEN** o wizard mostra o erro e a sugestão, e `gerar_enredo` não é chamado

#### Scenario: PDF com intervalo e modo (teste automatizado)
- **WHEN** o usuário escolhe um PDF, preenche "Da página" 5 e "Até a página" 52, desliga "Seguir a história à risca" e clica em "Criar"
- **THEN** o projeto é criado com `seguir_documento` false e o documento é enviado com `pagina_inicio` 5 e `pagina_fim` 52

## ADDED Requirements

### Requirement: Prévia do PDF no wizard
Ao escolher um PDF, o passo Ideia SHALL chamar a análise prévia e mostrar o total de páginas e a numeração usada ("numeração do PDF" ou "posição no arquivo"). Com "Da página" e "Até a página" preenchidos, SHALL mostrar o começo da página inicial e da final, o tamanho do recorte e a estimativa de episódios (`ceil(caracteres / (minutos × 600))`). Falha na análise SHALL aparecer no campo de arquivo.

#### Scenario: Prévia do intervalo (teste automatizado)
- **WHEN** a análise falsa devolve 60 páginas com rótulos e o usuário preenche "Da página" "5" e "Até a página" "8"
- **THEN** a tela mostra "60 páginas · numeração do PDF", o começo da página "5" e da página "8", a soma dos tamanhos das páginas 5 a 8 e a estimativa de episódios para 5 minutos

#### Scenario: Prévia na tela (verificação na tela)
- **WHEN** o usuário escolhe um PDF real com capa e índice antes da página 1 e digita um intervalo
- **THEN** o começo mostrado na prévia confere com o texto das páginas que ele vê no leitor de PDF

### Requirement: Páginas e modo do documento no wizard
Com um PDF escolhido, o passo Ideia SHALL mostrar "Da página" e "Até a página" (opcionais; vazios = o arquivo todo), que aceitam a numeração indicada pela prévia. Com qualquer documento, SHALL mostrar o interruptor "Seguir a história à risca", ligado por padrão. Página que não existe na numeração, início depois do fim ou recorte acima de 1.000.000 de caracteres SHALL bloquear o avanço com mensagem.

#### Scenario: Campos só com PDF (teste automatizado)
- **WHEN** o usuário escolhe um `.md` e depois troca por um PDF
- **THEN** com o `.md` aparece só o interruptor, e com o PDF aparecem também os dois campos de página e a prévia

#### Scenario: Intervalo inválido no wizard (teste automatizado)
- **WHEN** com a análise de 60 páginas, o usuário preenche "Da página" 10 e "Até a página" 3, e depois "Até a página" 99
- **THEN** nos dois casos o campo mostra a mensagem de erro e o passo Ideia não fica válido

### Requirement: Páginas no card do episódio
O card do episódio na etapa Roteiro SHALL mostrar "Páginas <intervalo>" (ou "Página <n>") quando a listagem traz `paginas`, e nada quando é nulo.

#### Scenario: Páginas no card (teste automatizado)
- **WHEN** a listagem traz um episódio com `paginas` "17–23" e outro com `paginas` nulo
- **THEN** o primeiro card mostra "Páginas 17–23" e o segundo não mostra páginas
