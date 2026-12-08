# Spec Delta

## ADDED Requirements

### Requirement: Card de cena com vídeo na etapa Render
Cada card de cena da etapa Render SHALL mostrar a imagem e, ao lado ou abaixo, o vídeo da cena
num player quando `video.mp4` existir, o progresso do job de vídeo em andamento e uma ação para
gerar ou refazer o vídeo quando houver imagem.

#### Scenario: Player do clipe (verificação na tela)
- **WHEN** o usuário abre a etapa Render de um projeto cujas cenas já têm `video.mp4`
- **THEN** cada card mostra a imagem e um player que toca o clipe da cena

#### Scenario: Progresso do vídeo no card (verificação na tela)
- **WHEN** um job de vídeo de uma cena está em execução
- **THEN** o card dessa cena mostra a barra de progresso com o percentual e, ao concluir, o player

### Requirement: Seletor de modo de vídeo e vídeos pendentes
As opções do render SHALL ter um seletor de modo de vídeo com "Ken Burns" habilitado e
"Movimento (IA)" desabilitado com a dica "em breve". A etapa SHALL ter o botão "Gerar vídeos
pendentes", desabilitado quando nenhuma cena tem imagem sem vídeo.

#### Scenario: Modo movimento desabilitado (verificação na tela)
- **WHEN** o usuário abre as opções do render
- **THEN** "Ken Burns" está selecionado e "Movimento (IA)" aparece desabilitado com "em breve"

#### Scenario: Gerar vídeos pendentes (verificação na tela)
- **WHEN** há cenas com imagem e sem vídeo e o usuário clica em "Gerar vídeos pendentes"
- **THEN** só essas cenas mostram progresso de vídeo e terminam com o player
