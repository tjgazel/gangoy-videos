# Proposal

## Why

Os testes de 09–10/12/2026 escolheram os motores novos da reformulação (Z-Image Turbo bf16 para imagem, Wan 2.2 14B em 480p para vídeo de IA, ACE-Step 1.5 para música, MMAudio em bf16 para efeitos e SeedVR2 para upscale), e todos cabem nas duas placas de 16 GB da máquina. Hoje o app ainda gera com SDXL, LTX e Wan 5B, instala modelo por modelo (com a lista repetida nas telas Modelos e Sistema) e usa uma única instância do ComfyUI numa só placa, deixando a segunda GPU parada. Esta change é a base da próxima (`tipos-de-cena`), que vai usar esses motores nas cenas.

## What Changes

- **Kits de modelos:** o catálogo passa a ser instalado por kit: `imagem` (Z-Image Turbo bf16 + codificador + VAE), `video_ia` (Wan 2.2 14B I2V fp8, LoRAs de 4 passos, VAE e codificador), `base` (ACE-Step 1.5 e MMAudio, com o nó customizado do MMAudio) e `upscale` (SeedVR2 3B). Cada kit mostra estado, tamanho e o que falta; um arquivo usado por dois kits conta para os dois; remover um kit só apaga o que nenhum outro kit instalado usa.
- **Motor de imagem novo:** `render_imagem` passa a gerar com o Z-Image Turbo. O estilo de cada visual vira texto no prompt. **BREAKING:** saem do catálogo o SDXL Base, RealVisXL, Juggernaut, Animagine e as LoRAs SDXL.
- **Motor de vídeo novo:** `render_movimento` passa a usar o Wan 2.2 14B I2V em 832x480 com as LoRAs de 4 passos (dois estágios, ruído alto e baixo). **BREAKING:** saem o LTX-Video (e a configuração de resolução do LTX) e o Wan 2.2 5B.
- **Visuais:** os quatro visuais continuam (`desenho_2d`, `animacao_3d`, `realista`, `livro_ilustrado`), apontando para o kit `imagem` e, quando usam movimento por IA, para o `video_ia`.
- **Duas GPUs:** o app sobe uma instância do ComfyUI por placa escolhida (porta 8188 na GPU 0, 8189 na GPU 1…). Os jobs de imagem e de vídeo de IA ficam num grupo comum e cada placa livre pega o próximo, desde que ela termine antes do que a outra terminaria, pelo tempo médio que cada placa levou nos últimos jobs do mesmo tipo.
- **Telas:** Modelos lista por kit (o que cada visual usa, instalar e remover kit). Sistema deixa de repetir os modelos e mostra as placas: em quais roda o ComfyUI, porta, estado e tempo médio por tipo de job.

**Fora do escopo:**
- Os jobs de música, efeitos sonoros e upscale, os tipos de cena e a linha do tempo com trilha: são da `tipos-de-cena` (aqui esses kits só instalam).
- Formato vertical, FLUX.3 e outros motores opcionais.
- Apagar do disco os arquivos dos modelos antigos (o usuário apaga pela pasta; a tela só lista o catálogo novo).
- LoRA personalizada para o Z-Image.

## Capabilities

### New Capabilities
- `kits-modelos`: kits do catálogo, estado por kit, instalação e remoção de kit, nó customizado de um kit e a tela Modelos por kit.
- `instancias-comfyui`: uma instância do ComfyUI por placa, distribuição dos jobs entre as placas pelo tempo estimado e a seção de placas na tela Sistema.

### Modified Capabilities
- `modelos-peso`: sai a seção Modelos da tela Sistema.
- `visual-projeto`: os visuais passam a usar o Z-Image Turbo e os kits.
- `render-comfyui`: grafo de imagem do Z-Image, detecção por instância e estilo do visual no prompt no lugar do gatilho da LoRA.
- `movimento-ia`: grafo do Wan 2.2 14B com 4 passos; saem os pacotes de movimento e os parâmetros do LTX; checagem de pesos pelo kit.
- `auto-abrir-comfyui`: auto-início e encerramento de uma instância por placa.
- `fila-jobs`: agendador e executor com o grupo de jobs do ComfyUI dividido entre as placas.

## Impact

- **Backend:** `backend/modelos/` (catálogo, kits novos, visuais; sai `pacotes_movimento.ts` e as rotas de pacotes), `backend/comfyui/` (grafos do Z-Image e do Wan 14B, várias instâncias, processos), `backend/fila/` (escolha de placa e worker por placa), `backend/midia/` (URL do ComfyUI pela placa do job), `backend/nucleo/config.ts` e `backend/sistema/` (placas do ComfyUI).
- **Contratos:** `compartilhado/contratos/modelos.ts` e `movimento.ts` (kits no lugar de pacotes).
- **Frontend:** `telas/modelos.tsx`, `telas/sistema.tsx`, `componentes/modelos/*`, `componentes/sistema/*`, `componentes/serie/cards_visual.tsx`.
- **Ambiente:** o nó `ComfyUI-MMAudio` é instalado pelo kit `base`, com o pip preso à versão atual do torch.
- **Disco:** cerca de 21 GB (imagem), 38 GB (vídeo de IA), 15 GB (base) e 4 GB (upscale).
