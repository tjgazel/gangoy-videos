# Spec Delta

## ADDED Requirements

### Requirement: Tela de renderização
A tela "Render" SHALL exibir: os estilos disponíveis (LoRAs do ComfyUI) com
nome amigável e descrição em pt-BR, o seletor de duração por cena (3-6 s) e
o total de vídeo estimado. O botão "Renderizar tudo" SHALL acionar os jobs
`render_imagem` e `render_video` para todas as cenas. O progresso por cena
SHALL ser visível em tempo real via SSE, com status por cena e substituição
do placeholder pela imagem gerada.

#### Scenario: Seleção de estilo e duração (F2, verificação na tela)
- **WHEN** o usuário abre a tela Render de um projeto
- **THEN** vê a lista de estilos (LoRAs) com descrição em pt-BR, o seletor
  de duração (3-6 s) e o total estimado em segundos

#### Scenario: Progresso por cena (F2, verificação na tela)
- **WHEN** o usuário clica em "Renderizar tudo"
- **THEN** cada cena mostra o status atual (pendente/executando/concluído/erro)
  em tempo real, substituindo o placeholder pela imagem ao concluir

#### Scenario: Exportar MP4 final (F2, verificação na tela)
- **WHEN** todas as cenas têm `video.mp4` gerado e o usuário clica em "Exportar MP4"
- **THEN** o job de exportação inicia, mostra progresso, e ao concluir exibe o
  caminho do arquivo `projetos/<alias>/video_final.mp4` e o tamanho do arquivo
