# Spec Delta

## ADDED Requirements

### Requirement: Fichas de objetos e cenários
Cada ficha do projeto SHALL ter um tipo: `personagem` (padrão, inclusive nas fichas existentes), `objeto` ou `cenario`. Objetos e cenários SHALL ter nome, `descricao_visual`, `descricao_visual_en`, seed e origem, sem gênero nem voz. O nome SHALL ser único no projeto entre todos os tipos. A API de personagens SHALL devolver o tipo e aceitá-lo na criação.

#### Scenario: Fichas antigas viram personagem (teste automatizado)
- **WHEN** a migration roda num banco com personagens já cadastrados
- **THEN** todos ficam com tipo `personagem`, com gênero e voz como estavam

#### Scenario: Criar objeto pela API (teste automatizado)
- **WHEN** o cliente cria a ficha "Ovo" com tipo `objeto` e visual
- **THEN** a resposta traz o tipo `objeto`, sem gênero nem voz, e o objeto não entra no rodízio de vozes

#### Scenario: Nome repetido entre tipos (teste automatizado)
- **WHEN** já existe o personagem "Léo" e o cliente cria o cenário "Léo"
- **THEN** a API responde 409 citando o nome repetido
