## Context

O enredo lê o texto em `projetos.documento_historia`, divide esse texto em partes por episódio (`dividir_em_partes`) e manda o texto inteiro na fase 1 (`montar_prompt_plano_documento`), num pedido só. Cada episódio já guarda o trecho em `episodios.texto_fonte`, e a fase 2 já recebe só o trecho do bloco. Com documento, os prompts são sempre fiéis ao texto. O PDF é extraído com `extractText(pdf, { mergePages: true })`, num texto só.

## Decisions

**D1 · `documento_historia` passa a ser o recorte.** As páginas ficam na tabela nova, e o recorte (as páginas do intervalo, juntadas com `\n\n`) é gravado em `documento_historia`. A fase 2, os blocos e a cadeia de episódios continuam lendo o mesmo campo e o `texto_fonte`.

**D2 · Extração por página e rótulos.** O PDF é lido com `extractText(pdf, { mergePages: false })`, um texto por página, normalizado pela `normalizar` atual. Os rótulos vêm de `pdf.getPageLabels()` do pdf.js (devolve `null` quando o PDF não tem numeração própria). Rótulos em que todas as páginas valem a própria posição contam como "sem rótulos". `.txt` e `.md` viram uma página só, sem rótulo.

**D3 · Migration 020.**
- Tabela `documento_paginas (projeto_id TEXT NOT NULL, numero INTEGER NOT NULL, rotulo TEXT, texto TEXT NOT NULL, PRIMARY KEY (projeto_id, numero))`, com `numero` sendo a posição no arquivo.
- Em `projetos`: `documento_paginas_total`, `documento_pagina_inicio`, `documento_pagina_fim` (posições, nulos) e `seguir_documento INTEGER NOT NULL DEFAULT 1`.
- Em `episodios`: `pagina_inicio` e `pagina_fim` (posições, nulos).
- Projetos antigos com documento recebem 1 página com o texto atual e o intervalo 1 a 1.
- `excluir_projeto` passa a apagar também as páginas e os episódios do projeto (o apagar episódios faltava).

**D4 · Análise sem estado.** `POST /api/documentos/analisar` reaproveita a extração do upload e não grava nada. Para um PDF de 2.000 páginas, a resposta tem uns 400 KB (200 caracteres por página), o que é aceitável numa API local. O wizard envia o arquivo duas vezes (análise e criação); descartado guardar a análise num arquivo temporário com um token, que pediria limpeza e expiração para economizar poucos segundos.

**D5 · Ordem das validações no upload.** Extensão, extração, PDF sem texto, limite do documento inteiro (6.000.000), intervalo e limite do recorte (1.000.000). Só então grava tudo numa transação: apaga as páginas antigas, insere as novas e atualiza o projeto. Qualquer erro antes deixa o documento anterior intacto. O corpo passa de 20 MB para 50 MB. Os limites ficam em constantes exportadas, para o teste trocar o do recorte.

**D6 · Divisão com páginas.** `dividir_em_partes` passa a receber as páginas do recorte (`{ numero, texto }[]`) e quebra cada página em parágrafos marcados com o número dela. O agrupamento de parágrafos é o mesmo de hoje (com a regra da última parte curta); cada parte guarda a página do primeiro e do último parágrafo. Um parágrafo que atravessa duas páginas no PDF vira dois, um em cada página, o que não muda o tamanho das partes de forma relevante. O formato "17–23" da listagem é montado com os rótulos, quando existem.

**D7 · Leitura aos poucos.** A fase 1 com documento troca o pedido único por lotes: episódios seguidos até 12.000 caracteres de trecho (um episódio maior que isso vai sozinho). Cada pedido leva o título, a instrução extra, o modo (`seguir_documento`), o elenco (cadastrado mais o já encontrado), o resumo acumulado e os trechos numerados pelo número do episódio, e devolve `{ ok, resumo, personagens, episodios: [{ numero, titulo, resumo }] }` com exatamente os episódios do lote. O resumo acumulado é limitado a 3.000 caracteres pelo prompt, e o servidor corta o que passar disso. Cada lote tem uma nova tentativa em caso de JSON inválido ou fora do esquema, como já acontece na fase 2. O job atualiza a etapa a cada lote. Tudo (cast, episódios e enredo) é gravado numa transação só, no fim; uma falha no meio recomeça a leitura do zero na próxima geração. Sem documento, o plano continua num pedido só, com o teto de 20 episódios. Descartado guardar o progresso por lote para retomar: pediria estado parcial no banco e só compensa quando a geração por episódio (change `resumo-geral-aprovado`) existir.

**D8 · Teto de episódios.** Com documento, o teto passa a 300, conferido depois da divisão e antes do primeiro pedido, com 422 sugerindo um intervalo menor ou mais minutos por episódio. Com 1.000.000 de caracteres e 5 minutos por episódio, a divisão dá uns 333 episódios, então o teto também protege contra recortes grandes com episódios curtos.

**D9 · `seguir_documento` nos prompts.** É um campo do projeto, e não do upload, porque vale para a história toda. Ligado, os textos de hoje ficam iguais. Desligado, "não invente fatos nem personagens" e a exigência de usar todas as frases do trecho trocam por "use o trecho como base: pode adaptar, resumir e criar cenas e falas, mantendo os acontecimentos principais", nos lotes e na fase 2.

**D10 · Wizard.** Ao escolher um PDF, o passo Ideia chama a análise e guarda o resultado. Os campos de página são texto (aceitam rótulos como "iv"). A validação local usa a análise: rótulo ou posição existentes, início antes do fim e recorte até 1.000.000. O `enviar_documento` do `api.ts` ganha um parâmetro opcional `{ pagina_inicio, pagina_fim }`, mandado na query.

**D11 · Conferência da narração.** A verificação no app mostrou o modelo criando cenas só visuais e deixando parágrafos do narrador de fora, embora o prompt peça o contrário. Depois de validar o esquema de um bloco com documento e `seguir_documento` ligado, uma função pura `frases_faltando(trecho, falas)` divide o trecho em frases (por `.`, `!`, `?` e quebras de linha), normaliza (minúsculas, espaços únicos, sem aspas, travessões e pontuação final) e devolve as frases que não aparecem dentro da concatenação normalizada das falas. Cenas sem fala também contam como problema. Com falta, entra a nova tentativa que já existe na fase 2, com a lista das frases no prompt e a instrução de pô-las como fala do narrador, em cenas próprias ou nas cenas visuais que as ilustram. Se a segunda resposta ainda deixar frases de fora, o bloco é gravado assim mesmo (falhar o episódio inteiro por uma frase seria pior), e o número de frases que faltaram é somado na coluna nova `episodios.frases_faltando` (INTEGER, padrão 0, migration 021), que a listagem devolve. Frases curtas (até 3 palavras) não contam, para não reprovar por títulos ou exclamações soltas.

## Risks / Trade-offs

- Tempo: um recorte de 150 mil caracteres vira uns 13 pedidos na leitura, mais a cadeia de cenas de todos os episódios, que só passa a ser sob demanda na próxima change. O usuário pode cancelar pela fila.
- O resumo acumulado limitado a 3.000 caracteres perde detalhes de histórias longas. É o preço de caber no contexto do modelo local; o resumo de cada episódio guarda o detalhe local.
- Rótulos de PDF variam: há livros com rótulos repetidos (cada parte recomeçando do 1). A regra "primeira ocorrência a partir do início" e a prévia no wizard reduzem o erro, mas o usuário pode precisar ajustar o intervalo.
- Trocar o intervalo exige reenviar o arquivo.
- Guardar 6 milhões de caracteres por projeto aumenta o `gangoy.sqlite` em até uns 12 MB por projeto com livro inteiro.
