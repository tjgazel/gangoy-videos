# Spec Delta

## Purpose
Permitir que o usuário parta de uma história já escrita: o app extrai o texto do arquivo e o modelo
só o divide em cenas, sem mudar o enredo nem os personagens.

## ADDED Requirements

### Requirement: Upload do documento
`POST /api/projetos/:id/documento?nome=<arquivo>` SHALL receber o arquivo cru, com até 20 MB:
- `.txt` e `.md` SHALL ser lidos como UTF-8;
- `.pdf` SHALL ter o texto extraído no Node, pelo `unpdf`.

O app SHALL guardar só o texto normalizado (`documento_historia`) e o nome (`documento_nome`), e
SHALL responder `200 { nome, caracteres }`. `DELETE` na mesma rota SHALL remover o documento.

#### Scenario: Texto e Markdown (teste automatizado)
- **WHEN** um `.md` com 3 parágrafos é enviado
- **THEN** a resposta é 200 com o nome e o número de caracteres, e o projeto guarda o texto

#### Scenario: PDF com texto (teste automatizado)
- **WHEN** um PDF pequeno de teste, com texto, é enviado
- **THEN** o texto extraído contém as frases do PDF

### Requirement: Documento recusado
O upload SHALL ser recusado com 422, no formato de erro padrão e com `sugestao`, quando a extensão não é suportada, quando o texto passa de 60.000 caracteres ou quando o PDF não tem texto selecionável. O documento anterior SHALL continuar gravado.

#### Scenario: Arquivo recusado (teste automatizado)
- **WHEN** é enviado um `.docx`, um texto com 60.001 caracteres ou um PDF só com imagem
- **THEN** a resposta é 422 com `erro` e `sugestao` em pt-BR, e o documento anterior continua gravado

### Requirement: Divisão do documento em episódios
Com documento, o servidor SHALL dividir o texto em partes de no máximo `max_min_episodio × 60 × 10` caracteres, cortando só entre parágrafos; um parágrafo maior que o limite SHALL virar uma parte sozinho. Uma última parte menor que `(max_min_episodio − 1) × 600` caracteres SHALL ser juntada à anterior quando a soma couber em `(max_min_episodio + 1) × 600`. Cada parte SHALL virar um episódio, com o trecho em `texto_fonte`, e o número de episódios SHALL ser o número de partes.

#### Scenario: Última parte curta juntada (teste automatizado)
- **WHEN** com `max_min_episodio` 5 (limite de 3.000), o documento tem 3 parágrafos de 1.400 caracteres e um final de 500
- **THEN** saem 2 partes, e a segunda contém o parágrafo final

#### Scenario: Divisão determinística (teste automatizado)
- **WHEN** um documento de 10 parágrafos de 1.000 caracteres é dividido com `max_min_episodio` 4 (limite de 2.400)
- **THEN** saem 5 partes, de 2 parágrafos cada, e nenhuma corta um parágrafo

### Requirement: Blocos do documento
O trecho de cada episódio SHALL ser cortado de novo entre parágrafos em blocos de até 900 caracteres (cerca de 1,5 min), gravados em `episodios.blocos`, um job por bloco.

#### Scenario: Trecho em blocos (teste automatizado)
- **WHEN** o trecho de um episódio tem 4 parágrafos de 400 caracteres
- **THEN** saem 2 blocos, de 2 parágrafos cada

### Requirement: Prompts fiéis ao documento
Com documento:
- a fase 1 SHALL receber o documento inteiro e devolver o enredo, o cast e um título por parte;
- a fase 2 SHALL receber só o trecho do episódio, com a instrução de segmentar o texto em cenas, usar as falas do texto e não inventar fatos nem personagens;
- a descrição do projeto, quando não vazia, SHALL entrar como instrução extra.

Quando o prompt passa de 12.000 caracteres, o pedido ao Ollama SHALL levar `options.num_ctx`, conforme o D7 do design.

#### Scenario: Prompt fiel ao documento (teste automatizado)
- **WHEN** o enredo de um projeto com documento é gerado com um Ollama fake
- **THEN** o prompt da fase 2 do episódio 1 contém o trecho dele e a instrução de não inventar, e o pedido leva `num_ctx` quando o prompt passa de 12.000 caracteres

#### Scenario: Documento vira vídeo (verificação na tela)
- **WHEN** o usuário cria um projeto com um PDF de uma história curta e gera o enredo
- **THEN** a etapa Roteiro lista os episódios, e as cenas e falas seguem o texto do PDF
