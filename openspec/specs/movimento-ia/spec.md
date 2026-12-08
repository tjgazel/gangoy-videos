# movimento-ia Specification

## Purpose
Gerar o clipe de cada cena com movimento real a partir da imagem da cena (img2vid) no ComfyUI
local, com LTX-Video ou Wan 2.2 5B, pesos instalados pela tela e queda segura para Ken Burns.

## Requirements

### Requirement: Job de vídeo por movimento
No modo `movimento`, o vídeo de uma cena SHALL ser um job `render_movimento` com referência
`video:<projeto_id>:cena_<n>` que envia `imagem.png` ao ComfyUI, roda o workflow img2vid do
modelo do projeto só com nós nativos, baixa o clipe e grava `video.mp4` (H.264) na pasta da cena,
na resolução do projeto e com a duração do clipe da cena, com progresso de 0 a 100.

#### Scenario: Clipe gerado com ComfyUI fake (teste automatizado)
- **WHEN** o job roda contra um ComfyUI HTTP fake que aceita o upload, o prompt e devolve um clipe
- **THEN** o progresso chega a 100, `video.mp4` existe na pasta da cena e o fake recebeu um
  workflow com os nós do modelo do projeto e a imagem enviada

#### Scenario: Cena sem imagem (teste automatizado)
- **WHEN** o job roda e `imagem.png` da cena não existe
- **THEN** o job termina em erro pedindo que a imagem seja gerada primeiro, sem falar com o ComfyUI

#### Scenario: Clipe real no ComfyUI (verificação na tela)
- **WHEN** com os pesos instalados, o usuário gera o vídeo de uma cena com LTX e depois com Wan
- **THEN** o card mostra o progresso e, ao fim, um player com movimento visível a partir da imagem

### Requirement: Workflows img2vid nativos
O workflow de cada modelo SHALL usar só nós do ComfyUI core, com quadros na regra do modelo:
LTX-Video `8k+1` quadros (até 145) a 24 fps e Wan 2.2 5B `4k+1` quadros (até 121) a 24 fps, seed
da cena e prompt da cena. Clipe mais curto que a duração da cena SHALL ser esticado pelo ffmpeg.

#### Scenario: Grafo LTX válido (teste automatizado)
- **WHEN** o workflow LTX é montado para uma cena de 4 s
- **THEN** usa `CheckpointLoaderSimple`, `CLIPLoader` tipo `ltxv`, `LTXVImgToVideo`,
  `LTXVConditioning` e `SaveWEBM`, com `length` 97 e todas as ligações apontando para nós existentes

#### Scenario: Grafo Wan válido (teste automatizado)
- **WHEN** o workflow Wan é montado para uma cena de 6 s
- **THEN** usa `UNETLoader`, `CLIPLoader` tipo `wan`, `VAELoader`, `Wan22ImageToVideoLatent` e
  `SaveWEBM`, com `length` 121, e a conversão final estica o clipe para 6 s

### Requirement: Pacotes de pesos de movimento
`GET /api/movimento/pacotes` SHALL listar os pacotes `ltx` e `wan`, cada um com nome, arquivos,
tamanho total, bytes que faltam e estado (`instalado` | `parcial` | `ausente` | `baixando`).
`POST /api/movimento/pacotes/:id/instalar` SHALL baixar só os arquivos ausentes, um por vez,
com o progresso de cada arquivo no evento `modelo_progresso`, e só por pedido do usuário.

#### Scenario: Pacote parcial (teste automatizado)
- **WHEN** só um dos arquivos do pacote `wan` existe com o tamanho do catálogo
- **THEN** o pacote vem `parcial` com `faltam_bytes` igual à soma dos outros arquivos

#### Scenario: Instalar baixa só o que falta (teste automatizado)
- **WHEN** o pacote `ltx` tem um arquivo instalado e o pedido de instalação chega, com servidor fake
- **THEN** o fake recebe uma única requisição, a do arquivo ausente, e o pacote termina `instalado`

### Requirement: Checagens antes do envio
Antes de responder 202, pedir vídeo em modo `movimento` SHALL responder 422 em pt-BR quando
faltar peso do pacote do projeto. Na execução, o job SHALL conferir os nós nativos exigidos
e a VRAM livre da GPU do ComfyUI contra o mínimo do modelo; nó ausente SHALL virar erro
sugerindo atualizar o ComfyUI no painel Ferramentas.

#### Scenario: Pesos ausentes (teste automatizado)
- **WHEN** o projeto usa `wan` sem o pacote instalado e o vídeo de uma cena é pedido
- **THEN** a resposta é 422 citando o tamanho que falta e sugerindo "Instalar pesos" na etapa Render

#### Scenario: Nó ausente (teste automatizado)
- **WHEN** o ComfyUI fake não lista `Wan22ImageToVideoLatent`
- **THEN** o job termina em erro pt-BR sugerindo atualizar o ComfyUI, sem enviar prompt

### Requirement: Falta de VRAM e fallback para Ken Burns
Com VRAM livre abaixo do mínimo, ou com o ComfyUI acusando falta de memória, o job SHALL
gerar o clipe Ken Burns quando o projeto tem `fallback_ken_burns` ligado, marcando a etapa
"Ken Burns (sem VRAM)"; com o fallback desligado, SHALL terminar em erro pt-BR com sugestão.
O sistema SHALL NOT encerrar nem descarregar modelos do Ollama.

#### Scenario: Fallback ligado (teste automatizado)
- **WHEN** a GPU do ComfyUI tem menos VRAM livre que o mínimo do modelo e o fallback está ligado
- **THEN** nenhum prompt vai ao ComfyUI, o executor Ken Burns gera `video.mp4` e o job conclui

#### Scenario: Fallback desligado (teste automatizado)
- **WHEN** o ComfyUI fake responde ao histórico com erro de falta de memória e o fallback está desligado
- **THEN** o job termina em erro dizendo que faltou memória de vídeo e sugerindo LTX ou Ken Burns

### Requirement: Cancelamento do movimento
Cancelar um `render_movimento` em execução SHALL interromper o prompt no ComfyUI e SHALL NOT
deixar `video.mp4` parcial; um `video.mp4` anterior da cena SHALL ser preservado.

#### Scenario: Cancelar durante a espera (teste automatizado)
- **WHEN** o job é cancelado enquanto aguarda o histórico do ComfyUI fake
- **THEN** o fake recebe `POST /interrupt`, o job fica cancelado e o `video.mp4` anterior continua igual

### Requirement: Parâmetros do LTX
O grafo LTX SHALL usar a resolução da configuração `movimento_ltx_resolucao`, entre `832x480`, `960x544` e `1216x704`, com padrão `960x544`. O prompt negativo dos workflows de movimento SHALL ser o `NEGATIVO_MOVIMENTO`, próprio para vídeo (tremor, deformação, quadros borrados, texto), e não o negativo do SDXL. Passos, cfg e sampler continuam os atuais.

#### Scenario: Resolução da configuração (teste automatizado)
- **WHEN** a configuração está em `1216x704` e o workflow LTX é montado
- **THEN** `LTXVImgToVideo` recebe `width` 1216 e `height` 704; sem a configuração, recebe 960 e 544

#### Scenario: Negativo de vídeo (teste automatizado)
- **WHEN** o vídeo de uma cena é enfileirado
- **THEN** o negativo do job é o `NEGATIVO_MOVIMENTO` e não o negativo da imagem

### Requirement: Prompt de movimento por cena
O positivo do vídeo SHALL ser o `prompt_movimento` da cena seguido do `prompt_visual`. Sem `prompt_movimento`, SHALL ser usado o sufixo atual (`subtle natural motion, gentle camera movement`). O `prompt_movimento` SHALL entrar na assinatura do vídeo.

#### Scenario: Movimento da cena no positivo (teste automatizado)
- **WHEN** a cena tem `prompt_movimento` "the girl turns her head, slow camera push-in"
- **THEN** o positivo do job de vídeo começa por esse texto e não contém o sufixo fixo

#### Scenario: Movimento editado desatualiza o vídeo (teste automatizado)
- **WHEN** o `prompt_movimento` de uma cena com vídeo gerado muda
- **THEN** a listagem marca o vídeo da cena como desatualizado e a imagem não
