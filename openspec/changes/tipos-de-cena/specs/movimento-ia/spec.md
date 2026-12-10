## MODIFIED Requirements

### Requirement: Job de vídeo por movimento
Numa cena `video_ia`, o vídeo SHALL ser um job `render_movimento` com referência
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
- **WHEN** com o kit `video_ia` instalado, o usuário gera o vídeo de uma cena `video_ia` com o Wan 2.2 14B
- **THEN** o card mostra o progresso e, ao fim, um player com movimento visível a partir da imagem

### Requirement: Checagens antes do envio
Pedir o vídeo de uma cena `video_ia` sem algum arquivo do kit `video_ia` SHALL NOT criar job: a cena SHALL ser marcada como caída para imagem, com o motivo "kit Vídeo por IA não instalado". Na execução, o job SHALL conferir os nós nativos exigidos e a VRAM livre da placa que vai executá-lo contra o mínimo de 12 GB; nó ausente SHALL virar erro sugerindo atualizar o ComfyUI no painel Ferramentas.

#### Scenario: Pesos ausentes (teste automatizado)
- **WHEN** o kit `video_ia` não está instalado e o vídeo de uma cena `video_ia` com imagem é pedido
- **THEN** nenhum job é criado, e o estado de render traz a cena como caída para imagem, com o motivo do kit

#### Scenario: Nó ausente (teste automatizado)
- **WHEN** o ComfyUI fake não lista `WanImageToVideo`
- **THEN** o job termina em erro pt-BR sugerindo atualizar o ComfyUI, sem enviar prompt

## ADDED Requirements

### Requirement: Falta de memória cai para imagem animada
Com VRAM livre abaixo do mínimo, ou com o ComfyUI acusando falta de memória, o job SHALL concluir sem gravar `video.mp4`, marcando a cena como caída para imagem com o motivo "faltou memória de vídeo", para que ela seja desenhada como imagem animada. Não há opção de desligar essa queda. O sistema SHALL NOT encerrar nem descarregar modelos do Ollama.

#### Scenario: VRAM abaixo do mínimo (teste automatizado)
- **WHEN** a placa que executa o job tem menos VRAM livre que o mínimo
- **THEN** nenhum prompt vai ao ComfyUI, o job conclui, não existe `video.mp4` novo e a cena fica caída para imagem com o motivo

#### Scenario: Falta de memória no ComfyUI (teste automatizado)
- **WHEN** o ComfyUI fake responde ao histórico com erro de falta de memória
- **THEN** o job conclui com a cena caída para imagem, e a linha do tempo montada dá a ela o visual `imagem`

## REMOVED Requirements

### Requirement: Falta de VRAM e fallback para Ken Burns
**Reason**: o Ken Burns em ffmpeg e a opção `fallback_ken_burns` saem (design D6 e D7).
**Migration**: a queda passa a ser sempre para a imagem animada no Remotion, em "Falta de memória cai para imagem animada".
