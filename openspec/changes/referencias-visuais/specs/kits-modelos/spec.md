## MODIFIED Requirements

### Requirement: Kits do catálogo
O catálogo SHALL ter os kits `imagem` (FLUX.2 klein 4B fp8, codificador `qwen_3_4b`, VAE `flux2-vae`), `video_ia` (Wan 2.2 14B I2V fp8 de ruído alto e baixo, as duas LoRAs lightx2v de 4 passos, VAE `wan_2.1_vae`, codificador `umt5_xxl_fp8_e4m3fn_scaled`), `base` (ACE-Step 1.5 turbo, os 4 arquivos fp16 do MMAudio e o nó `ComfyUI-MMAudio`) e `upscale` (SeedVR2 3B int8 e VAE do SeedVR2). O catálogo SHALL NOT ter nenhum arquivo do Z-Image.

#### Scenario: Composição dos kits (teste automatizado)
- **WHEN** `GET /api/kits` é chamado
- **THEN** vêm os 4 kits, o `video_ia` lista 6 arquivos, e o `imagem` lista o FLUX.2 klein 4B fp8, o `qwen_3_4b` e o `flux2-vae`

#### Scenario: Kit antigo vira parcial (teste automatizado)
- **WHEN** o disco tem só os arquivos do kit `imagem` anterior (Z-Image Turbo, `qwen_3_4b` e `ae`)
- **THEN** o kit `imagem` vem `parcial`, com `faltam_bytes` igual à soma do FLUX.2 klein e do `flux2-vae`

### Requirement: Estado do kit
`GET /api/kits` SHALL devolver cada kit com `id`, `nome`, `descricao` em pt-BR, arquivos (id, nome, tamanho, estado), nós customizados (nome, estado), `tamanho_total`, `faltam_bytes`, os visuais que o usam e o estado: `instalado`, `parcial`, `ausente` ou `baixando`. Um arquivo usado por dois kits SHALL contar para os dois.

#### Scenario: Kit parcial (teste automatizado)
- **WHEN** só o arquivo do FLUX.2 klein existe com o tamanho do catálogo
- **THEN** o kit `imagem` vem `parcial`, com `faltam_bytes` igual à soma do codificador e do VAE

#### Scenario: Arquivo compartilhado (teste automatizado)
- **WHEN** dois kits listam o mesmo arquivo e ele está instalado
- **THEN** o arquivo aparece `instalado` nos dois kits e não entra no `faltam_bytes` de nenhum

#### Scenario: Kit com nó ausente (teste automatizado)
- **WHEN** todos os arquivos do kit `base` existem, mas a pasta do nó `ComfyUI-MMAudio` não
- **THEN** o kit vem `parcial` e o nó aparece como ausente
