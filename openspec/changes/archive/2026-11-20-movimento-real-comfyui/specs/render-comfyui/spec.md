# Spec Delta

## MODIFIED Requirements

### Requirement: Renderização de vídeo por cena
O sistema SHALL enfileirar o vídeo de cada cena somente após o `render_imagem` da mesma cena
concluir, escolhendo o job pelo `modo_video` do projeto: `ken_burns` enfileira `render_video`
(clipe ffmpeg, spec `video-por-cena`) e `movimento` enfileira `render_movimento` (img2vid no
ComfyUI, spec `movimento-ia`). Os dois SHALL gravar o MP4 em
`projetos/<alias>/cena_<ordem>/video.mp4`.

#### Scenario: Renderização de vídeo bem-sucedida (F2, teste automatizado)
- **WHEN** um job `render_video` é executado no modo `ken_burns` com `imagem.png` já presente no workspace
- **THEN** o MP4 é salvo em `projetos/<alias>/cena_<ordem>/video.mp4`

#### Scenario: Vídeo sem imagem anterior (F2, teste automatizado)
- **WHEN** um job `render_video` é executado mas `imagem.png` não existe
- **THEN** o job falha com mensagem em pt-BR indicando que a imagem deve ser gerada primeiro

#### Scenario: Imagem concluída encadeia o vídeo (teste automatizado)
- **WHEN** "Renderizar tudo" é acionado e o job de imagem de uma cena conclui com sucesso
- **THEN** o job de vídeo da mesma cena é enfileirado com referência `video:<projeto_id>:cena_<ordem>`,
  `render_video` no modo `ken_burns` e `render_movimento` no modo `movimento`

#### Scenario: Nenhum workflow de vídeo do ComfyUI ativo (teste automatizado)
- **WHEN** um job de vídeo é executado no modo `ken_burns`
- **THEN** nenhum prompt é enviado ao ComfyUI
