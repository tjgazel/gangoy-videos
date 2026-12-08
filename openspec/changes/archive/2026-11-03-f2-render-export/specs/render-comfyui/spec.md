# Spec Delta

## Purpose
Geração de imagens e vídeos por cena via ComfyUI local, cada cena como job na
fila com status via SSE e arquivos gravados no workspace.

## ADDED Requirements

### Requirement: Detecção do ComfyUI
O sistema SHALL detectar se o ComfyUI responde em `localhost:8188` e SHALL
reportar status "presente" ou "ausente". O app SHALL NOT instalar ou iniciar o
ComfyUI internamente.

#### Scenario: ComfyUI ausente (F2, teste automatizado)
- **WHEN** o sistema verifica a saúde do ComfyUI e o endpoint não responde
- **THEN** o status retornado é "ausente"

#### Scenario: ComfyUI presente (F2, teste automatizado)
- **WHEN** o sistema verifica e `localhost:8188` responde
- **THEN** o status retornado é "presente"

### Requirement: Renderização de imagem por cena
O sistema SHALL enviar um job `render_imagem` à fila para cada cena, passando o
prompt (descrição da cena), seed, estilo (LoRA) e resolução. O job SHALL
gravar o PNG em `projetos/<alias>/cena_<ordem>/imagem.png`.

#### Scenario: Renderização de imagem bem-sucedida (F2, teste automatizado)
- **WHEN** um job `render_imagem` é executado com parâmetros válidos e o ComfyUI responde
- **THEN** o PNG é salvo em `projetos/<alias>/cena_<ordem>/imagem.png`

#### Scenario: ComfyUI indisponível (F2, teste automatizado)
- **WHEN** um job `render_imagem` é executado e o ComfyUI não responde
- **THEN** o job falha com mensagem em pt-BR e o status na fila é "erro"

### Requirement: Renderização de vídeo por cena
O sistema SHALL enviar um job `render_video` à fila para cada cena, executando
somente após o `render_imagem` da mesma cena concluir. O job SHALL gravar o
MP4 em `projetos/<alias>/cena_<ordem>/video.mp4`.

#### Scenario: Renderização de vídeo bem-sucedida (F2, teste automatizado)
- **WHEN** um job `render_video` é executado com `imagem.png` já presente no workspace
- **THEN** o MP4 é salvo em `projetos/<alias>/cena_<ordem>/video.mp4`

#### Scenario: Vídeo sem imagem anterior (F2, teste automatizado)
- **WHEN** um job `render_video` é executado mas `imagem.png` não existe
- **THEN** o job falha com mensagem em pt-BR indicando que a imagem deve ser gerada primeiro

### Requirement: Progresso de renderização por cena
O sistema SHALL reportar o progresso via SSE indicando o status por cena
("pendente", "executando", "concluido", "erro") e o número da cena em execução.

#### Scenario: Progresso visível em tempo real (F2, verificação na tela)
- **WHEN** o usuário aciona "Renderizar tudo" na tela Render
- **THEN** a interface mostra o status atual de cada cena em tempo real,
  substituindo o placeholder pela imagem gerada conforme cada job conclui
