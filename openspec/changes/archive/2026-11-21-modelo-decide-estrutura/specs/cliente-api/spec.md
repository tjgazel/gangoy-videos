# Spec Delta

## Purpose
Corrige a leitura do estado de voz no detalhe e adiciona as funções de modelos,
personagem editável e documento ao cliente.

## MODIFIED Requirements

### Requirement: Funções de voz e tipos Voz e EstadoVoz no cliente
O cliente SHALL expor `listar_vozes`, `sintetizar_vozes`, `sintetizar_voz_cena` e
`obter_estado_voz` (`GET /api/voz/:id/estado` → `EstadoVoz | null`), com os tipos `Voz`
e `EstadoVoz` (`alias` e `cenas` com `ordem`, `status` e `audio`). O detalhe SHALL
consumir `obter_estado_voz(id)` e tratar `null` (sem `TypeError`).

#### Scenario: Detalhe lê o estado de voz (F5, teste automatizado)
- **WHEN** o detalhe chama `obter_estado_voz(id)` num projeto com enredo gerado
- **THEN** a lista de cenas vem de `EstadoVoz.cenas`; sem enredo, o detalhe trata `null` sem travar

## ADDED Requirements

### Requirement: Modelos Ollama
O cliente SHALL expor `listar_modelos` (`GET /api/modelos` → array de `{ nome }`), a ser
consumido pelo seletor de modelo do novo projeto.

#### Scenario: Seletor usa a lista real (F5, verificação na tela)
- **WHEN** o formulário de novo projeto abre
- **THEN** o seletor de modelo lista os modelos do Ollama devolvidos pela API

### Requirement: Atualizar personagem
O cliente SHALL expor `atualizar_personagem` (`PUT /api/projetos/:id/personagens/:personagemId`
com `{ nome?, descricao_visual?, voz? }` → o `Personagem` atualizado).

#### Scenario: Editar personagem (F5, teste automatizado)
- **WHEN** `atualizar_personagem(id, pid, { nome, descricao_visual })` é chamada
- **THEN** o cliente envia o `PUT` e devolve o `Personagem` com os novos valores

### Requirement: Documento
O cliente SHALL expor `enviar_documento` (`POST /api/projetos/:id/documento` com o
arquivo → o `Projeto` com `documento_historia` gravado).

#### Scenario: Enviar documento (F5, teste automatizado)
- **WHEN** `enviar_documento(id, arquivo)` é chamada
- **THEN** o cliente envia o arquivo e devolve o projeto com o texto extraído em `documento_historia`
