# Spec Delta

## MODIFIED Requirements

### Requirement: Elenco completo no plano
O prompt da fase 1 SHALL pedir, em `personagens`, todos os personagens que falam ou aparecem, cada um com `descricao_visual` e `genero`, e, em `objetos` e `cenarios`, os objetos e lugares que aparecem em 2 ou mais cenas ou são importantes para o enredo, cada um com `descricao_visual` e `descricao_visual_en`. O sync SHALL continuar só acrescentando: ficha que já existe não é sobrescrita.

#### Scenario: Prompt pede o elenco inteiro (teste automatizado)
- **WHEN** a fase 1 roda num projeto com a semente Bia já descrita
- **THEN** o prompt pede todos os personagens que falam ou aparecem, com visual e gênero, e a ficha da Bia não muda depois do sync

#### Scenario: Objetos e cenários do plano (teste automatizado)
- **WHEN** a fase 1 devolve o objeto "Ovo" e o cenário "Cabana do Léo", com visual nos dois idiomas
- **THEN** as duas fichas são criadas com o tipo certo, sem gênero nem voz, e uma segunda geração do plano não as sobrescreve

### Requirement: Personagens novos e presentes na fase 2
A resposta da fase 2 SHALL aceitar `personagens`, `objetos` e `cenarios` novos e, em cada cena, `presentes` (até 4 personagens e 2 objetos) e `cenario` (um nome). Personagens novos SHALL ser criados com visual e gênero e voz pelo rodízio; objetos e cenários novos, com visual. A cena SHALL gravar em `presentes` e `cenario` só os nomes que existem nas fichas do tipo certo depois do sync, incluindo o falante quando ele é personagem.

#### Scenario: Falante inventado ganha ficha (teste automatizado)
- **WHEN** a fase 2 devolve a falante nova "Rosa" em `personagens`, com visual e gênero feminino, e uma cena com `presentes: ["Rosa", "Bia", "Zé"]`
- **THEN** Rosa é criada com visual, gênero e uma voz feminina, e a cena grava `presentes` como ["Rosa", "Bia"] (Zé não existe)

#### Scenario: Objeto e cenário na cena (teste automatizado)
- **WHEN** a fase 2 devolve o objeto novo "Ovo" e uma cena com `presentes: ["Léo", "Ovo"]` e `cenario: "Praia"`, sem ficha de "Praia"
- **THEN** o Ovo é criado como objeto, a cena grava `presentes` ["Léo", "Ovo"] e `cenario` nulo

## ADDED Requirements

### Requirement: Contato com objetos e seres vivos no roteiro
O prompt das cenas SHALL pedir que, quando um personagem segura, carrega ou toca um objeto, o `prompt_visual` descreva as mãos e o contato de forma concreta. SHALL pedir também que um ser que nasce, fala ou age por conta própria seja personagem, e não objeto; o objeto de onde ele sai continua como objeto.

#### Scenario: Regras no prompt (teste automatizado)
- **WHEN** o prompt do plano e o do bloco são montados
- **THEN** os dois contêm a regra de descrever as mãos e o contato com o objeto e a regra de que um ser vivo que age é personagem

#### Scenario: Ovo nas mãos (verificação na tela)
- **WHEN** o episódio 1 de "As aventuras de Léo e o Dragão" é gerado de novo e a cena em que Léo leva o ovo para casa ganha imagem
- **THEN** o ovo aparece nas mãos do Léo, com a mesma aparência das outras cenas
