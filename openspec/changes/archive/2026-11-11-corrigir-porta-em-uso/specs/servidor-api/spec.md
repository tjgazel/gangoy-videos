# Spec Delta

## Purpose
Boot controlado do servidor da API: porta ocupada vira erro amigável em pt-BR, nunca crash obscuro.

## ADDED Requirements

### Requirement: Início controlado com porta em uso
O servidor da API SHALL, quando a porta pedida já estiver em uso por outro processo, falhar o início com erro controlado que identifica a porta em pt-BR, sem `TypeError` nem exceção não tratada.

#### Scenario: Porta 8787 em uso (teste automatizado)
- **WHEN** outro servidor está ouvindo na porta pedida e `iniciar()` é chamado
- **THEN** a promise é rejeitada com mensagem em pt-BR que contém o número da porta, e nenhum `TypeError` é lançado

#### Scenario: Início normal não muda (teste automatizado)
- **WHEN** a porta está livre e `iniciar()` é chamado
- **THEN** o servidor sobe e `instancia.porta` contém a porta efetivamente vinculada
