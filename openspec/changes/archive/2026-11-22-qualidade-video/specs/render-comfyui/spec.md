# Spec Delta

## MODIFIED Requirements

### Requirement: Prompt composto por cena
O prompt de cada cena SHALL ser montado a partir do `prompt_visual` da cena (em inglês), das fichas visuais em inglês (`descricao_visual_en`)
dos personagens presentes, do estilo do projeto e da resolução, e SHALL ter prompt positivo,
prompt negativo fixo não vazio e largura e altura compatíveis com SDXL. A descrição da cena e os
lados em português dos pares SHALL não entrar no prompt. Um personagem SHALL
ser presente quando for o `falante` da cena ou quando o nome aparecer como palavra inteira
na descrição ou na fala, sem diferenciar maiúsculas nem acentos.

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
