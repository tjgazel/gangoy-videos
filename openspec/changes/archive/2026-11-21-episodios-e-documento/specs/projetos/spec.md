# Spec Delta

## ADDED Requirements

### Requirement: Máximo de minutos por episódio
O projeto SHALL ter `max_min_episodio`, a duração alvo do episódio em minutos (tolerância de ±1), um inteiro de 3 a 10 com padrão 5, aceito na criação e no PUT. A migration 017 SHALL levar para 5 os valores antigos fora dessa faixa. Um PUT sem o campo SHALL manter o valor atual, e um valor fora da faixa SHALL dar 400. `num_cenas` SHALL aceitar qualquer total maior ou igual a 0, sem o teto antigo de 30.

#### Scenario: Padrão e atualização (teste automatizado)
- **WHEN** um projeto é criado sem `max_min_episodio` e depois recebe um PUT com 7
- **THEN** ele nasce com 5 e passa a ter 7; um PUT seguinte sem o campo mantém 7

#### Scenario: Fora da faixa (teste automatizado)
- **WHEN** um PUT manda `max_min_episodio` 2 ou 11
- **THEN** a resposta é 400 no formato de erro padrão

### Requirement: Documento fora do PUT
O PUT SHALL NOT aceitar nem alterar `documento_historia` e `documento_nome`: o documento só muda pela rota própria. A leitura do projeto SHALL trazer `documento_nome` e `documento_caracteres`, mas não o texto.

#### Scenario: PUT preserva o documento (teste automatizado)
- **WHEN** um projeto com documento recebe um PUT completo vindo da etapa Render
- **THEN** `documento_nome` e o texto continuam iguais
