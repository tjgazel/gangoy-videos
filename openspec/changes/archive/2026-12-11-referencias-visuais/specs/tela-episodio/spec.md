## ADDED Requirements

### Requirement: Referências no card da cena
O card da cena SHALL mostrar, junto do player, as miniaturas das referências que a cena consulta, com o nome de cada ficha, e a lista das fichas presentes sem referência aprovada, só como aviso: a geração da cena SHALL continuar disponível. Cena sem fichas presentes SHALL não mostrar essa área.

#### Scenario: Miniaturas e faltas (teste automatizado)
- **WHEN** o estado da cena traz as referências da "Ana" e da "Cabana" e o "Léo" sem referência
- **THEN** o card mostra as duas miniaturas com os nomes e o texto "Sem referência: Léo", e o botão de gerar a cena continua habilitado

#### Scenario: Cena sem fichas (teste automatizado)
- **WHEN** o estado da cena vem sem referências e sem fichas presentes
- **THEN** o card não mostra a área de referências
