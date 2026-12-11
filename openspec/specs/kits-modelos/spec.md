# kits-modelos Specification

## Purpose
Os pesos do ComfyUI organizados em kits (imagem, vídeo de IA, base de áudio e upscale), instalados e removidos por kit na tela Modelos, com progresso, conferência de sha256 e nós customizados com versão fixa.

## Requirements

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

### Requirement: Instalar kit
`POST /api/kits/:id/instalar` SHALL baixar só os arquivos ausentes do kit, um por vez, com o progresso de cada um no evento `modelo_progresso`, e instalar os nós customizados ausentes, sempre por pedido do usuário. Kit já instalado SHALL responder `200` sem baixar nada; id desconhecido SHALL responder `404` em pt-BR. Falta de espaço em disco SHALL recusar o pedido antes de baixar, citando quanto falta.

#### Scenario: Baixa só o que falta (teste automatizado)
- **WHEN** o kit `video_ia` tem 2 dos 6 arquivos instalados e o pedido chega, com servidor de download falso
- **THEN** o falso recebe 4 requisições, uma por arquivo ausente, e o kit termina `instalado`

#### Scenario: Disco cheio (teste automatizado)
- **WHEN** o espaço livre informado é menor que o `faltam_bytes` do kit mais 1 GB
- **THEN** a resposta é recusa em pt-BR citando o espaço que falta, e nada é baixado

### Requirement: Nó customizado do kit
Instalar o nó customizado de um kit SHALL clonar o repositório na versão fixada pelo catálogo em `ferramentas/comfyui/custom_nodes/` e instalar as dependências no Python do ComfyUI sem trocar a versão instalada do `torch`. Falha no clone ou nas dependências SHALL deixar o kit `parcial` com o erro em pt-BR.

#### Scenario: Dependências presas ao torch (teste automatizado)
- **WHEN** o nó do kit `base` é instalado com o executor de comandos falso
- **THEN** o comando de dependências recebe a restrição da versão atual do `torch` e o clone usa a versão fixada

### Requirement: Reinício após instalar nó
Depois de instalar um nó customizado, o sistema SHALL reiniciar as instâncias do ComfyUI que ele mesmo lançou. Uma instância ativa que o app não lançou SHALL receber o aviso "reinicie o ComfyUI para usar o nó", sem ser reiniciada.

#### Scenario: Instância de fora não é reiniciada (teste automatizado)
- **WHEN** o nó é instalado com uma instância lançada pelo app e outra que já estava ativa no boot
- **THEN** só a lançada pelo app é reiniciada e a resposta traz o aviso para a outra

#### Scenario: Nó aparece no ComfyUI (verificação na tela)
- **WHEN** o usuário instala o kit `base` pela tela Modelos com o app rodando
- **THEN** o ComfyUI lançado pelo app reinicia sozinho e passa a listar os nós do MMAudio

### Requirement: Remover kit
`POST /api/kits/:id/remover` SHALL apagar os arquivos do kit que nenhum outro kit instalado ou parcial usa e SHALL NOT apagar nós customizados nem arquivos fora do catálogo. A tela SHALL pedir confirmação citando quantos GB serão liberados.

#### Scenario: Preserva o compartilhado (teste automatizado)
- **WHEN** os kits A e B estão instalados, compartilham um arquivo, e o kit A é removido
- **THEN** os arquivos só de A são apagados, o compartilhado continua e B segue `instalado`

### Requirement: Tela Modelos por kit
A tela Modelos SHALL mostrar um card por kit com nome, descrição, tamanho total, o que falta baixar, os visuais que o usam, a barra de progresso durante o download e os botões "Instalar" (ou "Completar", quando parcial) e "Remover". Os arquivos do kit SHALL aparecer numa lista recolhida dentro do card, com estado e tamanho de cada um.

#### Scenario: Cards dos kits (teste automatizado)
- **WHEN** a tela Modelos abre com a API devolvendo o kit `imagem` instalado e o `video_ia` ausente
- **THEN** aparecem 4 cards; o de imagem mostra "Remover" e o de vídeo mostra "Instalar" com o tamanho

#### Scenario: Instalar pela tela (verificação na tela)
- **WHEN** o usuário instala o kit `upscale` na tela Modelos
- **THEN** a barra avança por arquivo e o card termina como instalado
