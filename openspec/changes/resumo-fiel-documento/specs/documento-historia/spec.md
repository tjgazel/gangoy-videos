## MODIFIED Requirements

### Requirement: Divisão do documento em episódios
Com documento nos modos `integral` e `inspiracao`, o servidor SHALL dividir o recorte em partes de no máximo `max_min_episodio × 600` caracteres, cortando só entre parágrafos e sem juntar parágrafos de páginas diferentes num mesmo parágrafo; um parágrafo maior que o limite SHALL virar uma parte sozinho. A regra da última parte curta continua. Cada parte SHALL virar um episódio, com o trecho em `texto_fonte` e as páginas da primeira e da última linha em `pagina_inicio` e `pagina_fim`. No modo `resumo`, a divisão SHALL seguir os fatos (spec `resumo-fiel-documento`).

#### Scenario: Última parte curta juntada (teste automatizado)
- **WHEN** com `max_min_episodio` 5 (limite de 3.000), o documento tem 3 parágrafos de 1.400 caracteres e um final de 500
- **THEN** saem 2 partes, e a segunda contém o parágrafo final

#### Scenario: Divisão determinística (teste automatizado)
- **WHEN** um documento de 10 parágrafos de 1.000 caracteres é dividido com `max_min_episodio` 4 (limite de 2.400)
- **THEN** saem 5 partes, de 2 parágrafos cada, e nenhuma corta um parágrafo

#### Scenario: Páginas de cada parte (teste automatizado)
- **WHEN** um recorte das páginas 10 a 13, com 2 parágrafos de 1.400 caracteres por página, é dividido com `max_min_episodio` 5
- **THEN** a primeira parte tem `pagina_inicio` 10 e a última tem `pagina_fim` 13, e as páginas das partes seguem em ordem, sem buracos

#### Scenario: Modo resumo não divide por tamanho (teste automatizado)
- **WHEN** o plano de um projeto com documento e `modo_documento` `"resumo"` é gerado
- **THEN** o número de episódios vem dos fatos marcados, e não do tamanho do recorte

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
