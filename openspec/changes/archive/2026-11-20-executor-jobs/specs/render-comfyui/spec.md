## MODIFIED Requirements

### Requirement: Progresso de renderização por cena
O sistema SHALL reportar o progresso via SSE indicando o status por cena ("pendente", "executando", "concluido", "erro", "interrompido"), a porcentagem (0–100) e a etapa de cada job `render_imagem` e `render_video`. O progresso SHALL vir do polling de `/history` do ComfyUI, estimado pelo tempo decorrido sobre uma duração esperada por tipo de job e limitado a 90 % até o ComfyUI concluir. Ao cancelar, o job SHALL pedir `POST /interrupt` ao ComfyUI.

#### Scenario: Progresso estimado com ComfyUI falso (teste automatizado)
- **WHEN** o ComfyUI falso demora três polls para concluir um `render_imagem`
- **THEN** o job reporta etapas "Na fila do ComfyUI" e "Gerando imagem" com progresso crescente e menor ou igual a 90 antes de concluir com 100

#### Scenario: Cancelar render interrompe o ComfyUI (teste automatizado)
- **WHEN** um `render_imagem` em execução é cancelado
- **THEN** o ComfyUI falso recebe `POST /interrupt` e o job termina `interrompido`

#### Scenario: Progresso visível em tempo real (F2, verificação na tela)
- **WHEN** o usuário aciona "Renderizar tudo" na etapa Render
- **THEN** cada cena mostra o status, a porcentagem e a etapa em tempo real
