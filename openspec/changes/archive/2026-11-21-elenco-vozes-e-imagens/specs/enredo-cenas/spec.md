# Spec Delta

## ADDED Requirements

### Requirement: Elenco completo no plano
O prompt da fase 1 SHALL pedir, em `personagens`, todos os personagens que falam ou aparecem, cada um com `descricao_visual` e `genero`. O sync SHALL continuar só acrescentando personagens: quem já existe não é sobrescrito.

#### Scenario: Prompt pede o elenco inteiro (teste automatizado)
- **WHEN** a fase 1 roda num projeto com a semente Bia já descrita
- **THEN** o prompt pede todos os personagens que falam ou aparecem, com visual e gênero, e a ficha da Bia não muda depois do sync

### Requirement: Personagens novos e presentes na fase 2
A resposta da fase 2 SHALL aceitar `personagens` (novos, com visual e gênero) e, em cada cena, `presentes` (até 4 nomes). Os personagens novos SHALL ser criados com visual e gênero, recebendo voz pelo rodízio por gênero. A cena SHALL gravar em `presentes` só os nomes que existem no cast depois do sync, incluindo o falante quando ele é personagem.

#### Scenario: Falante inventado ganha ficha (teste automatizado)
- **WHEN** a fase 2 devolve a falante nova "Rosa" em `personagens`, com visual e gênero feminino, e uma cena com `presentes: ["Rosa", "Bia", "Zé"]`
- **THEN** Rosa é criada com visual, gênero e uma voz feminina, e a cena grava `presentes` como ["Rosa", "Bia"] (Zé não existe)

### Requirement: Fala limpa ao gravar
A fala de cada cena SHALL passar por `limpar_rubrica` antes de ser gravada, tanto na fase 2 quanto na geração de uma fase só.

#### Scenario: Cena gravada sem rubrica (teste automatizado)
- **WHEN** o modelo devolve a fala "— Conheço, sim — respondeu a avó."
- **THEN** a cena é gravada com a fala "Conheço, sim."
