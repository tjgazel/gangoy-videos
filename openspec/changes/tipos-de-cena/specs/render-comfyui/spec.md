## MODIFIED Requirements

### Requirement: Renderização de vídeo por cena
O sistema SHALL enfileirar o vídeo de uma cena `video_ia` somente após o `render_imagem` da mesma cena concluir (a imagem gerada com as referências que a cena consulta, requisito "Imagem da cena com referências") e, se a voz da mesma cena estiver na fila, depois que ela concluir, com o job `render_movimento` (img2vid no ComfyUI, spec `movimento-ia`), que grava o MP4 em `projetos/<alias>/cena_<ordem>/video.mp4`. O prompt do `render_movimento` SHALL NOT trazer a legenda das referências ("Reference images: ..."), que vale só para a imagem. Cenas `imagem` e `grafico` SHALL NOT ter job de vídeo.

#### Scenario: Renderização de vídeo bem-sucedida (F2, teste automatizado)
- **WHEN** um job `render_movimento` é executado com `imagem.png` já presente no workspace e um ComfyUI fake que devolve o clipe
- **THEN** o MP4 é salvo em `projetos/<alias>/cena_<ordem>/video.mp4`

#### Scenario: Vídeo sem imagem anterior (F2, teste automatizado)
- **WHEN** um job `render_movimento` é executado mas `imagem.png` não existe
- **THEN** o job falha com mensagem em pt-BR indicando que a imagem deve ser gerada primeiro

#### Scenario: Imagem concluída encadeia o vídeo (teste automatizado)
- **WHEN** o render de uma cena `video_ia` (`POST /api/render/:id/cena/:ordem`) é pedido e o job de imagem conclui com sucesso
- **THEN** o job `render_movimento` da mesma cena é enfileirado com referência `video:<projeto_id>:cena_<ordem>`

#### Scenario: Prompt do vídeo sem a legenda das referências (teste automatizado)
- **WHEN** o vídeo de uma cena `video_ia` com personagem de referência aprovada é enfileirado
- **THEN** o prompt do `render_movimento` não contém "Reference images", e o do `render_imagem` da mesma cena contém

#### Scenario: Imagem concluída com a voz na fila (teste automatizado)
- **WHEN** a imagem de uma cena `video_ia` conclui enquanto a voz da mesma cena ainda executa
- **THEN** o `render_movimento` só é enfileirado quando a voz conclui; se a voz for cancelada, nenhum vídeo é enfileirado

#### Scenario: Nenhum workflow de vídeo do ComfyUI ativo (teste automatizado)
- **WHEN** o job de imagem de uma cena `imagem` conclui
- **THEN** nenhum job de vídeo é enfileirado e nenhum prompt de vídeo é enviado ao ComfyUI

### Requirement: Progresso de renderização por cena
O sistema SHALL reportar o progresso via SSE indicando o status por cena ("pendente", "executando", "concluido", "erro", "interrompido"), a porcentagem (0–100) e a etapa de cada job `render_imagem` e `render_movimento`. O progresso SHALL vir do polling de `/history` do ComfyUI, estimado pelo tempo decorrido sobre uma duração esperada por tipo de job e limitado a 90 % até o ComfyUI concluir. Ao cancelar, o job SHALL pedir `POST /interrupt` ao ComfyUI.

#### Scenario: Progresso estimado com ComfyUI falso (teste automatizado)
- **WHEN** o ComfyUI falso demora três polls para concluir um `render_imagem`
- **THEN** o job reporta etapas "Na fila do ComfyUI" e "Gerando imagem" com progresso crescente e menor ou igual a 90 antes de concluir com 100

#### Scenario: Cancelar render interrompe o ComfyUI (teste automatizado)
- **WHEN** um `render_imagem` em execução é cancelado
- **THEN** o ComfyUI falso recebe `POST /interrupt` e o job termina `interrompido`

#### Scenario: Progresso visível em tempo real (F2, verificação na tela)
- **WHEN** o usuário clica em "Gerar cena" em cenas do episódio
- **THEN** cada cena mostra o status, a porcentagem e a etapa em tempo real
