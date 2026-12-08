# Spec Delta

## MODIFIED Requirements

### Requirement: Tela de detalhe do projeto
A tela "Detalhe do Projeto" SHALL mostrar os personagens (nome + visual), o texto do enredo quando gerado e a lista de cenas (ordem, descrição, seed, duração), com um botão "Regenerar" e um botão "Voz" que leva à tela de voz do projeto.

#### Scenario: Detalhe e regeneração (F1 C-7, verificação na tela)
- **WHEN** o usuário abre um projeto e clica em "Regenerar"
- **THEN** a geração é reexecutada e as cenas exibidas são substituídas

#### Scenario: Botão de voz (F3, verificação na tela)
- **WHEN** o usuário abre o detalhe de um projeto
- **THEN** vê o botão "Voz" ao lado do "Render" e, ao clicar, chega à tela de voz do projeto

## ADDED Requirements

### Requirement: Tela de voz
A tela "Voz" SHALL exibir o modo do projeto ("narrado" × "personagens"), a seleção da voz do narrador e, em modo "personagens", a seleção de voz por personagem (vozes de `GET /api/vozes`, com fallback pt-BR). O botão "Sintetizar todas" SHALL acionar um job `sintetizar_voz` por cena. O status por cena (pendente/executando/concluído/erro) SHALL ser visível em tempo real via SSE, com indicação do `audio.wav` gerado em cada cena.

#### Scenario: Configuração de modo e vozes (F3, verificação na tela)
- **WHEN** o usuário abre a tela "Voz" de um projeto
- **THEN** vê o seletor de modo, a lista de vozes pt-BR para o narrador e, ao trocar para "personagens", um seletor de voz por personagem

#### Scenario: Síntese com progresso por cena (F3, verificação na tela)
- **WHEN** o usuário clica em "Sintetizar todas"
- **THEN** cada cena mostra o status atual (pendente/executando/concluído/erro) em tempo real e, ao concluir, o indicador do áudio da cena
