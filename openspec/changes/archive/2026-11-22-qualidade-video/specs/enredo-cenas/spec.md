# Spec Delta

## ADDED Requirements

### Requirement: Prompts da cena e fichas nos dois idiomas
O prompt do bloco SHALL pedir por cena `prompt_visual` (inglês, até 400, obrigatório no esquema), `prompt_visual_pt` (até 400) e o par opcional `prompt_movimento`/`prompt_movimento_pt` (até 200: o que se move e a câmera). As fases de personagens SHALL pedir `descricao_visual` e `descricao_visual_en`. O lado inglês que pareça português SHALL passar por `garantir_ingles` antes de gravar, e o hash de cada par SHALL ser gravado.

#### Scenario: Cena sem prompt visual é recusada (teste automatizado)
- **WHEN** o Ollama fake devolve uma cena sem `prompt_visual`
- **THEN** a validação falha e o job pede de novo pela regra de tentativas atual

#### Scenario: Inglês em português é traduzido antes de gravar (teste automatizado)
- **WHEN** o Ollama fake devolve a `descricao_visual_en` em português e, no pedido de tradução, o texto em inglês
- **THEN** o personagem é gravado com a tradução no lado inglês e a ficha em português como veio

#### Scenario: Pares gravados na cena (teste automatizado)
- **WHEN** o Ollama fake devolve os quatro campos numa cena
- **THEN** a cena gravada e a listagem trazem os quatro, com `traducao_desatualizada: false`
