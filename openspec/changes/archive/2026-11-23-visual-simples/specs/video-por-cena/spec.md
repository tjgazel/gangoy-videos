# Spec Delta

## MODIFIED Requirements

### Requirement: Duração do clipe da cena
A duração do clipe SHALL ser a do áudio da voz da cena (`audio.wav`) quando ele existir; sem
áudio, SHALL ser a duração de cena do projeto. Em ambos os casos o valor SHALL ficar limitado
à faixa do projeto: 3 a 6 segundos com movimento por IA e 3 a 12 com movimento suave.

#### Scenario: Áudio de 4,2 s (teste automatizado)
- **WHEN** a cena tem `audio.wav` com 4,2 s
- **THEN** o clipe é gerado com 4,2 s

#### Scenario: Áudio fora do intervalo (teste automatizado)
- **WHEN** num projeto com movimento por IA o áudio da cena tem 1,5 s ou 9 s
- **THEN** o clipe é gerado com 3 s ou 6 s, respectivamente; com movimento suave, o de 9 s fica com 9 s

#### Scenario: Cena sem áudio (teste automatizado)
- **WHEN** a cena não tem `audio.wav` e o projeto tem duração de cena 5 s
- **THEN** o clipe é gerado com 5 s
