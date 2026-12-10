## MODIFIED Requirements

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
