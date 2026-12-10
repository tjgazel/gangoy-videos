# estudio-episodio Specification

## Purpose
Tela de edição do episódio no padrão dos editores de vídeo: player no centro, linha do tempo com trilhas embaixo e inspector da cena ao lado, todos lendo a mesma linha do tempo.

## Requirements

### Requirement: Layout do Estúdio do episódio
A tela do episódio SHALL ser o Estúdio: cabeçalho do episódio no topo, player no centro, inspector da cena selecionada à direita e a linha do tempo embaixo, com as trilhas Narração, Cenas e Legenda alinhadas na mesma escala de tempo e uma agulha na posição atual do player.

#### Scenario: Trilhas renderizadas (teste automatizado)
- **WHEN** a tela abre um episódio com linha do tempo de 3 cenas
- **THEN** aparecem as trilhas Narração, Cenas e Legenda, com 3 blocos na trilha Cenas, cada um com largura proporcional à duração

#### Scenario: Estúdio na tela larga (verificação na tela)
- **WHEN** o usuário abre o episódio 1 de uma série numa tela de 1920 px
- **THEN** o player fica no centro, o inspector à direita e a linha do tempo embaixo ocupa a largura toda, no tema escuro do app

### Requirement: Episódio sem linha do tempo
Sem linha do tempo, o Estúdio SHALL mostrar a grade de cenas atual para gerar voz e imagens e um botão "Montar linha do tempo", habilitado só sem pendências da narração; com pendências, SHALL listar as cenas e o que falta em cada uma.

#### Scenario: Pendência listada (teste automatizado)
- **WHEN** o episódio não tem linha do tempo e a cena 2 tem fala sem voz
- **THEN** "Montar linha do tempo" fica desabilitado e a lista cita a cena 2 e a falta da voz

### Requirement: Navegação pela linha do tempo
Clicar num bloco da trilha Cenas SHALL selecionar a cena, levar o player ao início dela e abrir o inspector; tocar o player SHALL mover a agulha e destacar a cena atual.

#### Scenario: Clique na cena 2 (teste automatizado)
- **WHEN** o usuário clica no bloco da cena 2, que começa em 2,4 s
- **THEN** o player vai para 2,4 s e o inspector mostra a cena 2

### Requirement: Inspector da cena
O inspector SHALL mostrar e editar os campos da cena (fala, falante, prompts, movimento) e as ações de gerar voz, imagem e vídeo da cena, reaproveitando as regras da edição de cena, e SHALL permitir mover o corte de entrada e de saída da cena dentro do limite da linha do tempo.

#### Scenario: Mover o corte pelo inspector (teste automatizado)
- **WHEN** o usuário move o corte de saída da cena 1 em -0,5 s no inspector
- **THEN** o cliente envia o `PATCH` da linha do tempo com o ajuste e a trilha Cenas é redesenhada com a resposta

### Requirement: Linha do tempo desatualizada no Estúdio
Com a linha do tempo desatualizada, o Estúdio SHALL mostrar um aviso com "Remontar linha do tempo", que remonta e recarrega o player.

#### Scenario: Aviso de desatualizada (teste automatizado)
- **WHEN** a API devolve a linha do tempo com `desatualizada: true`
- **THEN** o aviso aparece e "Remontar linha do tempo" chama o `POST` da linha do tempo
