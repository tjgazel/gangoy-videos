# Spec Delta

## MODIFIED Requirements

### Requirement: Prompt composto por cena
O prompt de cada cena SHALL ser montado do `prompt_visual` (em inglês), das fichas em inglês (`descricao_visual_en`) dos personagens e objetos presentes e do cenário da cena, nessa ordem, do estilo e da resolução, com positivo, negativo fixo não vazio que inclui "floating objects" e tamanho compatível com SDXL. A descrição e o lado em português não entram. Sem `presentes` gravado, um personagem é presente quando é o falante ou o nome aparece como palavra inteira na descrição ou na fala, sem diferenciar maiúsculas nem acentos.

#### Scenario: Ficha visual entra no prompt (teste automatizado)
- **WHEN** a cena cita "Ana" e o projeto tem a personagem Ana com `descricao_visual_en` "red hair, green coat" e `descricao_visual` "cabelo ruivo"
- **THEN** o prompt positivo contém "Ana" e "red hair, green coat", e não contém "cabelo ruivo" nem a
  ficha de personagens ausentes

#### Scenario: Nome como parte de outra palavra (teste automatizado)
- **WHEN** a personagem se chama "Ana" e a cena diz "banana"
- **THEN** Ana não é considerada presente

#### Scenario: Sem fallback para a descrição (teste automatizado)
- **WHEN** a cena tem `prompt_visual` vazio e a descrição "Lia corre na praia"
- **THEN** o positivo não contém "Lia corre na praia"

#### Scenario: Objeto e cenário no prompt (teste automatizado)
- **WHEN** a cena tem `presentes` ["Léo", "Ovo"] e `cenario` "Cabana do Léo", com as três fichas em inglês
- **THEN** o positivo contém as fichas do Léo, do Ovo e da Cabana, nessa ordem, e o negativo contém "floating objects"
