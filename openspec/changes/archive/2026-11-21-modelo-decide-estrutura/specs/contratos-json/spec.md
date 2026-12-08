# Spec Delta

## Purpose
Estende os contratos de enredo e projeto com os campos da estrutura decidida pelo modelo.

## MODIFIED Requirements

### Requirement: Contratos zod de projeto, personagem, cena e enredo
Os contratos de projeto, personagem, cena e resposta de enredo SHALL ser `strict` e
rejeitar entrada inválida citando o caminho do campo, inclusive chaves desconhecidas. O
contrato de enredo SHALL aceitar `episodios` (array de grupos de cenas), `duracao_s`
(3-6) por cena e `personagens` (nome, `descricao_visual`, gênero); o contrato de projeto
SHALL aceitar `max_min_episodio` e `documento_historia`.

#### Scenario: Campos novos aceitos e inválidos rejeitados (F5, teste automatizado)
- **WHEN** são validados: enredo com `episodios` e `duracao_s: 4`; cena com `duracao_s: 7`;
  e projeto com `max_min_episodio: 0`
- **THEN** o primeiro é aceito e os demais são rejeitados citando o campo
