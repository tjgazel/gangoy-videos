# Spec Delta

## Purpose
Adiciona ao projeto o teto de minutos por episódio e o documento de história.

## ADDED Requirements

### Requirement: Máx. minutos por episódio
O contrato de projeto SHALL incluir `max_min_episodio` (inteiro ≥ 1, default 5), devolvido
nas respostas e usado pelo enredo para limitar a duração de cada episódio.

#### Scenario: Teto por projeto (F5, teste automatizado)
- **WHEN** um projeto é criado sem `max_min_episodio`
- **THEN** a resposta traz `max_min_episodio: 5`; um valor 0 ou negativo é rejeitado citando o campo

### Requirement: Documento de história
O contrato de projeto SHALL incluir `documento_historia` (string, opcional) com o texto
de uma história já escrita, gravado via upload. O app SHALL extrair o texto do arquivo
aceito (`.txt`/`.md` lidos diretos; `.pdf` via Python embutido) e guardá-lo como texto.

#### Scenario: Upload de documento (F5, teste automatizado)
- **WHEN** um arquivo é enviado para um projeto
- **THEN** `documento_historia` é gravado com o texto extraído e a `GET /api/projetos/:id` o devolve
