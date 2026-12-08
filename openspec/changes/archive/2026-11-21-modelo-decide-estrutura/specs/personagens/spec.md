# Spec Delta

## Purpose
Torna os personagens semente: o modelo descreve o cast, renomear preserva a aparência e
o personagem novo já nasce com voz condizente ao gênero.

## MODIFIED Requirements

### Requirement: Atualização da voz do personagem
`PUT /api/projetos/:id/personagens/:personagemId` SHALL atualizar a `voz` e, quando
presentes, o `nome` e a `descricao_visual` do personagem, devolvendo os campos;
personagem inexistente SHALL responder 404 com mensagem em pt-BR. Ao renomear, o `seed`
SHALL ser preservado (aparência fixa).

#### Scenario: Renomear preserva o seed (F5, teste automatizado)
- **WHEN** o `nome` de um personagem é atualizado
- **THEN** o novo nome é gravado e o `seed` anterior é mantido

## ADDED Requirements

### Requirement: Personagens do enredo
O enredo SHALL descrever todos os personagens que falam (nome, `descricao_visual` e
gênero); o sistema SHALL adicionar ao projeto apenas os que ainda não existem,
preservando os existentes em re-gerações.

#### Scenario: Personagem novo criado pelo enredo (F5, teste automatizado)
- **WHEN** o enredo descreve um personagem não cadastrado
- **THEN** ele é criado com nome, visual e voz, e os demais permanecem intactos

### Requirement: Voz por gênero
Personagem criado pelo enredo sem voz própria SHALL receber, por round-robin sobre o banco
de vozes filtrado pelo gênero do personagem, a primeira voz condizente. O gênero da voz
SHALL ser derivado do identificador (2º caractere `f`/`m`); banco vazio deixa o
personagem sem voz.

#### Scenario: Voz condizente ao gênero (F5, teste automatizado)
- **WHEN** um personagem novo com gênero feminino é criado pelo enredo e o banco tem vozes
- **THEN** ele recebe uma voz feminina do round-robin; sem banco de vozes, nasce sem voz
