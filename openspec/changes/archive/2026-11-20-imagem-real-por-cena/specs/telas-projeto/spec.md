# Spec Delta

## ADDED Requirements

### Requirement: Storyboard na etapa Render
A etapa Render SHALL mostrar as cenas em grade (storyboard), um card por cena com número,
trecho da descrição, prévia da imagem (placeholder se ainda não houver), o progresso do job
de imagem da cena e o botão "Re-gerar esta cena", que reenvia só aquela cena. A imagem do
card SHALL trocar sozinha quando o job da cena concluir.

#### Scenario: Grade com estados por cena (teste automatizado)
- **WHEN** a etapa monta com 3 cenas, uma com imagem, uma com job em 40% e uma sem nada
- **THEN** há 3 cards: o primeiro com `<img>` da rota de mídia, o segundo com o progresso
  40% e o terceiro com placeholder

#### Scenario: Re-gerar uma cena (teste automatizado)
- **WHEN** o usuário clica "Re-gerar esta cena" no card 2
- **THEN** a API de render da cena 2 é chamada uma vez e as outras cenas não

### Requirement: Checkpoint na etapa Render
O topo da etapa Render SHALL ter o seletor de checkpoint (só os instalados), que grava o
`checkpoint` do projeto, e o botão "Renderizar tudo". Sem checkpoint instalado, SHALL
mostrar aviso com link para Sistema › Modelos e desabilitar os botões de render.

#### Scenario: Trocar o checkpoint (teste automatizado)
- **WHEN** o usuário escolhe outro checkpoint instalado no seletor
- **THEN** o projeto é atualizado com o `checkpoint` escolhido

#### Scenario: Sem checkpoint instalado (teste automatizado)
- **WHEN** o catálogo não tem nenhum checkpoint instalado
- **THEN** a etapa mostra o aviso com link para Sistema › Modelos e os botões de render
  ficam desabilitados

#### Scenario: Storyboard com imagens reais (verificação na tela)
- **WHEN** o usuário renderiza um projeto de teste com o ComfyUI real
- **THEN** cada card mostra o progresso e, ao concluir, a imagem gerada da cena

### Requirement: Thumbnail no card da etapa Cenas
O card de cena da etapa Cenas SHALL mostrar a miniatura da imagem da cena quando ela
existir e um placeholder discreto quando não existir, sem mudar o restante do card.

#### Scenario: Card com e sem imagem (teste automatizado)
- **WHEN** o card recebe uma cena com imagem e outra sem
- **THEN** o primeiro mostra `<img>` da rota de mídia e o segundo o placeholder
