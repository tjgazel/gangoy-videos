## MODIFIED Requirements

### Requirement: Checagens antes do envio
Antes de responder 202, pedir vídeo em modo `movimento` SHALL responder 422 em pt-BR quando faltar algum arquivo do kit `video_ia`, citando o tamanho que falta e sugerindo instalar o kit na tela Modelos. Na execução, o job SHALL conferir os nós nativos exigidos e a VRAM livre da placa que vai executá-lo contra o mínimo de 12 GB; nó ausente SHALL virar erro sugerindo atualizar o ComfyUI no painel Ferramentas.

#### Scenario: Pesos ausentes (teste automatizado)
- **WHEN** o projeto usa movimento por IA sem o kit `video_ia` instalado e o vídeo de uma cena é pedido
- **THEN** a resposta é 422 citando o tamanho que falta e sugerindo instalar o kit "Vídeo por IA" na tela Modelos

#### Scenario: Nó ausente (teste automatizado)
- **WHEN** o ComfyUI fake não lista `WanImageToVideo`
- **THEN** o job termina em erro pt-BR sugerindo atualizar o ComfyUI, sem enviar prompt

## REMOVED Requirements

### Requirement: Workflows img2vid nativos
**Reason**: O LTX-Video e o Wan 2.2 5B saem do app.
**Migration**: Ver o requisito "Workflow de vídeo Wan 2.2 14B" desta spec.

### Requirement: Pacotes de pesos de movimento
**Reason**: Os pacotes `ltx` e `wan` dão lugar ao kit `video_ia`.
**Migration**: Use `GET /api/kits` e `POST /api/kits/video_ia/instalar` (spec `kits-modelos`).

### Requirement: Parâmetros do LTX
**Reason**: O LTX-Video sai do app; a configuração `movimento_ltx_resolucao` deixa de existir.
**Migration**: O vídeo de IA usa o Wan 2.2 14B em 832x480 (requisito "Workflows img2vid nativos"); o negativo de vídeo passa ao requisito "Negativo de vídeo".

## ADDED Requirements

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
