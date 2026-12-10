# movimento-ia Specification

## Purpose
Gerar o clipe de cada cena com movimento real a partir da imagem da cena (img2vid) no ComfyUI
local, com o Wan 2.2 14B do kit Vídeo de IA e queda segura para Ken Burns.

## Requirements

### Requirement: Job de vídeo por movimento
No modo `movimento`, o vídeo de uma cena SHALL ser um job `render_movimento` com referência
`video:<projeto_id>:cena_<n>` que envia `imagem.png` ao ComfyUI, roda o workflow img2vid do
Wan 2.2 14B só com nós nativos, baixa o clipe e grava `video.mp4` (H.264) na pasta da cena,
na resolução do projeto e com a duração do clipe da cena, com progresso de 0 a 100.

#### Scenario: Clipe gerado com ComfyUI fake (teste automatizado)
- **WHEN** o job roda contra um ComfyUI HTTP fake que aceita o upload, o prompt e devolve um clipe
- **THEN** o progresso chega a 100, `video.mp4` existe na pasta da cena e o fake recebeu um
  workflow com os nós do Wan 2.2 14B e a imagem enviada

#### Scenario: Cena sem imagem (teste automatizado)
- **WHEN** o job roda e `imagem.png` da cena não existe
- **THEN** o job termina em erro pedindo que a imagem seja gerada primeiro, sem falar com o ComfyUI

#### Scenario: Clipe real no ComfyUI (verificação na tela)
- **WHEN** com o kit `video_ia` instalado, o usuário gera o vídeo de uma cena com o Wan 2.2 14B
- **THEN** o card mostra o progresso e, ao fim, um player com movimento visível a partir da imagem

### Requirement: Checagens antes do envio
Antes de responder 202, pedir vídeo em modo `movimento` SHALL responder 422 em pt-BR quando faltar algum arquivo do kit `video_ia`, citando o tamanho que falta e sugerindo instalar o kit na tela Modelos. Na execução, o job SHALL conferir os nós nativos exigidos e a VRAM livre da placa que vai executá-lo contra o mínimo de 12 GB; nó ausente SHALL virar erro sugerindo atualizar o ComfyUI no painel Ferramentas.

#### Scenario: Pesos ausentes (teste automatizado)
- **WHEN** o projeto usa movimento por IA sem o kit `video_ia` instalado e o vídeo de uma cena é pedido
- **THEN** a resposta é 422 citando o tamanho que falta e sugerindo instalar o kit "Vídeo por IA" na tela Modelos

#### Scenario: Nó ausente (teste automatizado)
- **WHEN** o ComfyUI fake não lista `WanImageToVideo`
- **THEN** o job termina em erro pt-BR sugerindo atualizar o ComfyUI, sem enviar prompt

### Requirement: Falta de VRAM e fallback para Ken Burns
Com VRAM livre abaixo do mínimo, ou com o ComfyUI acusando falta de memória, o job SHALL
gerar o clipe Ken Burns quando o projeto tem `fallback_ken_burns` ligado, marcando a etapa
"Ken Burns (sem VRAM)"; com o fallback desligado, SHALL terminar em erro pt-BR com sugestão.
O sistema SHALL NOT encerrar nem descarregar modelos do Ollama.

#### Scenario: Fallback ligado (teste automatizado)
- **WHEN** a placa que executa o job tem menos VRAM livre que o mínimo e o fallback está ligado
- **THEN** nenhum prompt vai ao ComfyUI, o executor Ken Burns gera `video.mp4` e o job conclui

#### Scenario: Fallback desligado (teste automatizado)
- **WHEN** o ComfyUI fake responde ao histórico com erro de falta de memória e o fallback está desligado
- **THEN** o job termina em erro dizendo que faltou memória de vídeo e sugerindo Ken Burns ou esperar o Ollama liberar a GPU

### Requirement: Cancelamento do movimento
Cancelar um `render_movimento` em execução SHALL interromper o prompt no ComfyUI e SHALL NOT
deixar `video.mp4` parcial; um `video.mp4` anterior da cena SHALL ser preservado.

#### Scenario: Cancelar durante a espera (teste automatizado)
- **WHEN** o job é cancelado enquanto aguarda o histórico do ComfyUI fake
- **THEN** o fake recebe `POST /interrupt`, o job fica cancelado e o `video.mp4` anterior continua igual

### Requirement: Prompt de movimento por cena
O positivo do vídeo SHALL ser o `prompt_movimento` da cena seguido do `prompt_visual`. Sem `prompt_movimento`, SHALL ser usado o sufixo atual (`subtle natural motion, gentle camera movement`). O `prompt_movimento` SHALL entrar na assinatura do vídeo.

#### Scenario: Movimento da cena no positivo (teste automatizado)
- **WHEN** a cena tem `prompt_movimento` "the girl turns her head, slow camera push-in"
- **THEN** o positivo do job de vídeo começa por esse texto e não contém o sufixo fixo

#### Scenario: Movimento editado desatualiza o vídeo (teste automatizado)
- **WHEN** o `prompt_movimento` de uma cena com vídeo gerado muda
- **THEN** a listagem marca o vídeo da cena como desatualizado e a imagem não

### Requirement: Workflow de vídeo Wan 2.2 14B
O workflow de vídeo SHALL usar o Wan 2.2 14B I2V fp8 só com nós do ComfyUI core, em dois estágios (modelo de ruído alto nos 2 primeiros passos e de ruído baixo nos 2 últimos, cada um com a sua LoRA lightx2v de 4 passos, cfg 1), em 832x480 para projetos horizontais, com quadros `4k+1` (até 81) a 16 fps, a imagem da cena como quadro inicial, seed da cena e prompt da cena. Clipe mais curto que a duração da cena SHALL ser esticado pelo ffmpeg.

#### Scenario: Grafo Wan 14B válido (teste automatizado)
- **WHEN** o workflow é montado para uma cena de 5 s
- **THEN** usa dois `UNETLoader`, dois `LoraLoaderModelOnly`, `CLIPLoader` tipo `wan`, `VAELoader`, `WanImageToVideo` com 832x480 e `length` 81, dois `KSamplerAdvanced` (passos 0–2 e 2–4) e todas as ligações apontam para nós existentes

#### Scenario: Cena mais longa que o clipe (teste automatizado)
- **WHEN** o workflow é montado para uma cena de 6 s
- **THEN** o `length` fica em 81 e a conversão final estica o clipe para 6 s

### Requirement: Negativo de vídeo
O prompt negativo do workflow de vídeo SHALL ser o `NEGATIVO_MOVIMENTO`, próprio para vídeo (tremor, deformação, quadros borrados, texto), e não o negativo da imagem.

#### Scenario: Negativo de vídeo (teste automatizado)
- **WHEN** o workflow de vídeo é montado
- **THEN** o `CLIPTextEncode` do negativo recebe o `NEGATIVO_MOVIMENTO`
