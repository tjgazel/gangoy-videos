# documento-historia Specification

## Purpose
Permitir que o usuário parta de uma história já escrita: o app extrai o texto do arquivo e o modelo
só o divide em cenas, sem mudar o enredo nem os personagens.

## Requirements

### Requirement: Upload do documento
`POST /api/projetos/:id/documento?nome=<arquivo>` SHALL receber o arquivo cru, com até 50 MB. `.txt` e `.md` SHALL ser lidos como UTF-8 e contar como 1 página sem rótulo; `.pdf` SHALL ter o texto e o rótulo de cada página extraídos pelo `unpdf`. O app SHALL guardar as páginas normalizadas, o nome e o recorte em `documento_historia`, e SHALL responder `200 { nome, caracteres, paginas, pagina_inicio, pagina_fim }`. `DELETE` SHALL remover tudo.

#### Scenario: Texto e Markdown (teste automatizado)
- **WHEN** um `.md` com 3 parágrafos é enviado
- **THEN** a resposta é 200 com o nome, o número de caracteres, `paginas` 1, `pagina_inicio` 1 e `pagina_fim` 1, e o projeto guarda o texto

#### Scenario: PDF com texto (teste automatizado)
- **WHEN** um PDF pequeno de teste, com texto em 3 páginas, é enviado
- **THEN** o projeto guarda 3 páginas, cada uma com as frases dela, e `documento_historia` contém as frases das 3

#### Scenario: Remover o documento (teste automatizado)
- **WHEN** o cliente chama `DELETE` na rota do documento de um projeto com PDF
- **THEN** o texto, o nome, as páginas e o intervalo somem do projeto

### Requirement: Documento recusado
O upload e a análise SHALL ser recusados com 422, no formato de erro padrão e com `sugestao`, quando a extensão não é suportada, o PDF não tem texto selecionável ou o documento inteiro passa de 6.000.000 caracteres. O upload SHALL ser recusado também quando o intervalo é inválido ou o recorte passa de 1.000.000 caracteres. O documento anterior SHALL continuar gravado.

#### Scenario: Arquivo recusado (teste automatizado)
- **WHEN** é enviado um `.docx`, um texto com 6.000.001 caracteres ou um PDF só com imagem
- **THEN** a resposta é 422 com `erro` e `sugestao` em pt-BR, e o documento anterior continua gravado

#### Scenario: Recorte grande demais (teste automatizado)
- **WHEN** com o limite do recorte trocado para 50.000 no teste, um PDF de 3 páginas de 25.000 caracteres é enviado sem intervalo
- **THEN** a resposta é 422, e o `erro` cita o tamanho do recorte (75.004 caracteres, com os separadores entre páginas), o limite e as 3 páginas do arquivo

### Requirement: Divisão do documento em episódios
Com documento nos modos `integral` e `inspiracao`, o servidor SHALL dividir o recorte em partes de no máximo `duracao_min × 600` caracteres, com `duracao_min` do formato da série, cortando só entre parágrafos e sem juntar parágrafos de páginas diferentes num mesmo parágrafo; um parágrafo maior que o limite SHALL virar uma parte sozinho. A regra da última parte curta continua. Cada parte SHALL virar um episódio, com o trecho em `texto_fonte` e as páginas da primeira e da última linha em `pagina_inicio` e `pagina_fim`. No modo `resumo`, a divisão SHALL seguir os fatos (spec `resumo-fiel-documento`).

#### Scenario: Última parte curta juntada (teste automatizado)
- **WHEN** com `duracao_min` 5 no formato (limite de 3.000), o documento tem 3 parágrafos de 1.400 caracteres e um final de 500
- **THEN** saem 2 partes, e a segunda contém o parágrafo final

#### Scenario: Divisão determinística (teste automatizado)
- **WHEN** um documento de 10 parágrafos de 1.000 caracteres é dividido com `duracao_min` 4 no formato (limite de 2.400)
- **THEN** saem 5 partes, de 2 parágrafos cada, e nenhuma corta um parágrafo

#### Scenario: Páginas de cada parte (teste automatizado)
- **WHEN** um recorte das páginas 10 a 13, com 2 parágrafos de 1.400 caracteres por página, é dividido com `duracao_min` 5 no formato
- **THEN** a primeira parte tem `pagina_inicio` 10 e a última tem `pagina_fim` 13, e as páginas das partes seguem em ordem, sem buracos

#### Scenario: Modo resumo não divide por tamanho (teste automatizado)
- **WHEN** o plano de um projeto com documento e `modo_documento` `"resumo"` é gerado
- **THEN** o número de episódios vem dos fatos marcados, e não do tamanho do recorte

### Requirement: Blocos do documento
O trecho de cada episódio SHALL ser cortado de novo entre parágrafos em blocos de até 900 caracteres (cerca de 1,5 min), gravados em `episodios.blocos`, um job por bloco. Um parágrafo maior que 900 caracteres SHALL ser cortado entre frases e, se uma frase sozinha passar do limite, entre palavras, sem perder texto.

#### Scenario: Trecho em blocos (teste automatizado)
- **WHEN** o trecho de um episódio tem 4 parágrafos de 400 caracteres
- **THEN** saem 2 blocos, de 2 parágrafos cada

#### Scenario: Página sem quebra de parágrafo (teste automatizado)
- **WHEN** o trecho é um parágrafo só, com 50 frases e cerca de 3.800 caracteres
- **THEN** saem vários blocos de até 900 caracteres, cada um terminando no fim de uma frase, e juntos formam o trecho inteiro

### Requirement: Prompts fiéis ao documento
Com documento, cada lote da leitura SHALL receber só os trechos dos seus episódios, e a fase 2 só o trecho do bloco. No modo `integral`, os prompts SHALL mandar usar as falas do texto e não inventar fatos nem personagens; no modo `inspiracao`, SHALL mandar usar o trecho como base, podendo adaptar, resumir e criar cenas e falas. Os prompts do modo `resumo` seguem a spec `resumo-fiel-documento`. A descrição do projeto SHALL entrar como instrução extra. Acima de 12.000 caracteres, o pedido SHALL levar `options.num_ctx` (D7).

#### Scenario: Prompt fiel ao documento (teste automatizado)
- **WHEN** o enredo de um projeto com documento e `modo_documento` `"integral"` é gerado com um Ollama fake
- **THEN** o prompt da fase 2 do episódio 1 contém o trecho dele e a instrução de não inventar, e o pedido leva `num_ctx` quando o prompt passa de 12.000 caracteres

#### Scenario: Documento como inspiração (teste automatizado)
- **WHEN** o mesmo enredo é gerado com `modo_documento` `"inspiracao"`
- **THEN** o prompt do lote e o da fase 2 contêm o trecho e a permissão de adaptar e criar falas, sem a instrução de não inventar

#### Scenario: Documento vira vídeo (verificação na tela)
- **WHEN** o usuário cria um projeto com um PDF de uma história curta no modo Integral e gera o enredo
- **THEN** a etapa Roteiro lista os episódios, e as cenas e falas seguem o texto do PDF

### Requirement: Numeração das páginas
Quando o PDF tem rótulos de página, o intervalo SHALL ser lido nessa numeração: o início é a primeira página com o rótulo pedido, e o fim é a primeira com o rótulo pedido a partir do início. Sem rótulos, e em `.txt`/`.md`, SHALL valer a posição no arquivo, a partir de 1. Os rótulos SHALL ser guardados com as páginas.

#### Scenario: Rótulo diferente da posição (teste automatizado)
- **WHEN** um PDF de 6 páginas tem os rótulos "i", "ii", "1", "2", "3", "4" e é enviado com `pagina_inicio=1&pagina_fim=3`
- **THEN** o recorte tem o texto das posições 3, 4 e 5, e a resposta traz `pagina_inicio` 3 e `pagina_fim` 5 (posições)

#### Scenario: Sem rótulos (teste automatizado)
- **WHEN** um PDF de 5 páginas sem rótulos é enviado com `pagina_inicio=2&pagina_fim=4`
- **THEN** o recorte tem o texto das posições 2, 3 e 4

### Requirement: Recorte por páginas
O upload SHALL aceitar `pagina_inicio` e `pagina_fim` na query; sem eles, o recorte SHALL ser o arquivo inteiro. O recorte SHALL juntar as páginas do intervalo, em ordem, separadas por linha em branco. Página inexistente na numeração do arquivo, ou início depois do fim, SHALL dar 422 citando o total de páginas e a numeração usada.

#### Scenario: Intervalo inválido (teste automatizado)
- **WHEN** um PDF de 5 páginas sem rótulos é enviado com `pagina_fim=9`, depois com `pagina_inicio=4&pagina_fim=2`, e um `.md` com `pagina_inicio=2`
- **THEN** as três respostas são 422, e as duas do PDF citam "5 páginas"

### Requirement: Narração completa do trecho
Com documento e `modo_documento` `"integral"`, depois de cada bloco da fase 2 o servidor SHALL conferir se cada frase do trecho aparece nas falas das cenas (comparando sem diferenças de maiúsculas, espaços, aspas e travessões) e se nenhuma cena ficou sem fala. Faltando algo, SHALL pedir de novo uma vez, listando as frases que faltaram para virar fala do narrador. Se ainda faltar, o bloco SHALL ser gravado e o episódio SHALL informar quantas frases ficaram de fora.

#### Scenario: Narração que faltou é pedida de novo (teste automatizado)
- **WHEN** o Ollama fake devolve um bloco em que um parágrafo do trecho não aparece em nenhuma fala e, na nova tentativa, devolve o bloco completo
- **THEN** o segundo prompt lista as frases que faltaram, e as cenas gravadas são as da segunda resposta

#### Scenario: Falta mesmo depois da nova tentativa (teste automatizado)
- **WHEN** as duas respostas deixam 2 frases do trecho de fora
- **THEN** o bloco é gravado, o job conclui, e a listagem de episódios traz `frases_faltando` 2 para aquele episódio

#### Scenario: Modo inspiração não confere (teste automatizado)
- **WHEN** o mesmo trecho é gerado com `modo_documento` `"inspiracao"` e a resposta resume o parágrafo
- **THEN** não há nova tentativa por cobertura e nenhum aviso de frases

#### Scenario: Modo resumo não confere frases (teste automatizado)
- **WHEN** um bloco do modo `"resumo"` é gerado e a narração não repete as frases do trecho
- **THEN** não há nova tentativa por cobertura de frases, e vale só a conferência invertida da spec `resumo-fiel-documento`

### Requirement: Análise prévia do documento
`POST /api/documentos/analisar?nome=<arquivo>` SHALL ler o arquivo com as mesmas regras e limites do upload, sem gravar nada, e SHALL responder `{ nome, paginas, numeracao, rotulos, inicios, tamanhos }`: `numeracao` é `"rotulos"` ou `"posicao"`, `rotulos` é a lista de rótulos (ou `null`), `inicios` traz os primeiros 200 caracteres de cada página e `tamanhos` o número de caracteres de cada uma.

#### Scenario: Análise de um PDF (teste automatizado)
- **WHEN** um PDF de 3 páginas com rótulos "i", "ii" e "1" é analisado
- **THEN** a resposta traz `paginas` 3, `numeracao` "rotulos", os três rótulos, o começo e o tamanho de cada página, e nenhum projeto nem página é gravado

### Requirement: Leitura do documento aos poucos
Com documento, a fase 1 SHALL ler os episódios em lotes de episódios seguidos com até 12.000 caracteres de trecho (pelo menos 1 episódio por lote). Cada pedido SHALL levar o resumo acumulado (até 3.000 caracteres), o elenco conhecido e os trechos do lote, e SHALL devolver título e resumo de cada episódio do lote, os personagens novos e o resumo acumulado atualizado. O último resumo SHALL virar o enredo, e tudo SHALL ser gravado só no fim.

#### Scenario: Leitura em lotes (teste automatizado)
- **WHEN** um recorte vira 5 episódios de 5.000 caracteres e o Ollama fake responde a cada lote
- **THEN** há 3 pedidos (episódios 1–2, 3–4 e 5), o 2º e o 3º levam o resumo devolvido pelo anterior, e o enredo gravado é o resumo do último

#### Scenario: Progresso da leitura (teste automatizado)
- **WHEN** a mesma leitura roda dentro do job de enredo
- **THEN** a etapa do job passa por "Lendo o documento: parte 1 de 3", "parte 2 de 3" e "parte 3 de 3"

#### Scenario: Falha num lote (teste automatizado)
- **WHEN** o 2º lote devolve JSON inválido duas vezes
- **THEN** o job termina em `erro` com mensagem em pt-BR, e o projeto mantém o enredo, os episódios e as cenas anteriores
