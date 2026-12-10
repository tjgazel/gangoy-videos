# Spec Delta

## MODIFIED Requirements

### Requirement: Prévia do episódio com legendas
`GET /api/projetos/:id/episodios/:n/previa` SHALL devolver as cenas do episódio na ordem, cada uma com a duração do clipe, as URLs do vídeo, da imagem e do áudio que existirem e as legendas (`inicio`, `fim` em segundos dentro da cena, `texto`). Com palavras na cena, as legendas SHALL ser os blocos por palavra da linha do tempo (mesma regra do `.srt` da exportação), com tempos relativos à cena; sem palavras, SHALL valer a regra antiga: até 2 linhas de 42 caracteres e o tempo dividido pelo tamanho do texto, dentro do tempo do áudio.

#### Scenario: Legenda pelo tempo das palavras (teste automatizado)
- **WHEN** a cena 2 tem palavras e a fala "A guerra começou em agosto."
- **THEN** a prévia traz para a cena 2 dois blocos (4 + 1 palavras), com `inicio` da primeira palavra e `fim` da última de cada bloco

#### Scenario: Fala longa em duas legendas (teste automatizado)
- **WHEN** a cena 2 não tem palavras, tem uma fala de 150 caracteres e áudio de 9 s
- **THEN** a prévia traz para a cena 2 duas legendas seguidas, cobrindo de 0 a 9 s
