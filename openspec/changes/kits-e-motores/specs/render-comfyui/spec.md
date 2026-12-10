## MODIFIED Requirements

### Requirement: Workflow de imagem válido para o ComfyUI core
O grafo de imagem SHALL usar o Z-Image Turbo bf16 só com classes de nó do ComfyUI core (`UNETLoader`, `CLIPLoader`, `VAELoader`, `ModelSamplingAuraFlow`, `CLIPTextEncode`, `ConditioningZeroOut`, `EmptySD3LatentImage`, `KSampler`, `VAEDecode` e `SaveImage`), com 8 passos e cfg 1, na resolução do projeto, com todas as entradas obrigatórias de cada classe preenchidas e cada ligação apontando para um nó existente e uma saída de tipo compatível.

#### Scenario: Grafo confere com o esquema mínimo (teste automatizado)
- **WHEN** o grafo é montado para uma cena de projeto 720p e validado contra o esquema mínimo de nós versionado nos testes
- **THEN** a validação não aponta classe desconhecida, entrada obrigatória faltando nem ligação de tipo incompatível, e o latente vem em 1280x720

#### Scenario: Imagem real gerada pelo ComfyUI (verificação na tela)
- **WHEN** o usuário renderiza 2 cenas de um projeto de teste com o kit `imagem` instalado e o ComfyUI real ativo
- **THEN** as duas imagens aparecem no storyboard e os PNGs existem em `cena_<n>/imagem.png`

### Requirement: Detecção do ComfyUI
O sistema SHALL detectar, para cada placa da lista do ComfyUI, se a instância responde na porta dela (8188, 8189…) e SHALL reportar por placa o status "presente" ou "ausente"; o ComfyUI conta como presente quando ao menos uma instância responde. A instalação do ComfyUI em `ferramentas/comfyui/` é feita pelo app, pelo botão "Instalar" do painel Ferramentas, conforme a spec `ferramentas-ollama`; o início automático no carregamento é governado pela spec `auto-abrir-comfyui`.

#### Scenario: ComfyUI ausente (F2, teste automatizado)
- **WHEN** o sistema verifica a saúde das instâncias e nenhuma porta responde
- **THEN** o status retornado é "ausente" em todas as placas e no geral

#### Scenario: ComfyUI presente (F2, teste automatizado)
- **WHEN** a lista é `["0","1"]`, a porta 8188 responde e a 8189 não
- **THEN** a placa `0` vem "presente", a `1` vem "ausente" e o geral vem "presente"

## REMOVED Requirements

### Requirement: Gatilho do estilo no prompt
**Reason**: As LoRAs SDXL saem do catálogo; o estilo do visual passa a ser texto no prompt do Z-Image.
**Migration**: Ver o requisito "Estilo do visual no prompt" desta spec.

## ADDED Requirements

### Requirement: Estilo do visual no prompt
O prompt positivo da imagem SHALL terminar com o texto de estilo do visual do projeto (por exemplo, o de `desenho_2d` pede traço de desenho animado 2D e cores vivas). Projeto `personalizado` ou sem visual SHALL não ganhar texto de estilo. O texto de estilo SHALL entrar na assinatura da imagem pelo próprio prompt positivo.

#### Scenario: Estilo do visual (teste automatizado)
- **WHEN** o projeto usa o visual `desenho_2d` e a cena tem o `prompt_visual` "girl on the beach"
- **THEN** o prompt positivo contém "girl on the beach" e termina com o texto de estilo de `desenho_2d`

#### Scenario: Troca de visual invalida a imagem (teste automatizado)
- **WHEN** o visual do projeto muda de `desenho_2d` para `realista`
- **THEN** a assinatura da imagem das cenas muda e elas aparecem como desatualizadas
