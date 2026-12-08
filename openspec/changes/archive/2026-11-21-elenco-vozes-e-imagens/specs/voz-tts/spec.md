# Spec Delta

## ADDED Requirements

### Requirement: Fala sem rubrica na síntese
Antes de sintetizar, o texto da cena SHALL passar por `limpar_rubrica`. A função:
- SHALL tirar travessões e meias-riscas do início;
- SHALL cortar a atribuição feita com verbo de elocução, quando ele vem depois de um travessão ou de uma vírgula. A lista de verbos é a do design (D2).

A narração sem travessão SHALL ficar igual.

#### Scenario: Diálogo com atribuição (teste automatizado)
- **WHEN** a fala é "— É a mesma música — disse ela, baixinho."
- **THEN** o texto sintetizado é "É a mesma música."

#### Scenario: Narração preservada (teste automatizado)
- **WHEN** a fala é "Ele disse que ia chover."
- **THEN** o texto sintetizado é igual ao original
