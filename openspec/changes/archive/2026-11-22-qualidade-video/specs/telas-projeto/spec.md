# Spec Delta

## ADDED Requirements

### Requirement: Vozes do episódio conforme o modo
No modo `narrado`, a seção "Vozes deste episódio" SHALL mostrar só o seletor do narrador, mesmo quando as cenas têm personagens como falantes. No modo `personagens`, SHALL mostrar o narrador (se houver cena narrada) e cada personagem que fala, como hoje.

#### Scenario: Modo narrado (teste automatizado)
- **WHEN** o projeto está no modo `narrado` e as cenas têm a Lia como falante
- **THEN** a seção mostra só "Narrador"

#### Scenario: Modo personagens (teste automatizado)
- **WHEN** o projeto está no modo `personagens` e a Lia fala
- **THEN** a seção mostra o seletor da Lia

#### Scenario: Conferência no projeto narrado (verificação na tela)
- **WHEN** o usuário abre a edição de um episódio de projeto narrado
- **THEN** "Vozes deste episódio" mostra só o narrador
