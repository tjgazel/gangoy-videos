# cuda-gpu Specification

## Purpose
Fazer o Python embutido usar a GPU NVIDIA disponível: torch CUDA quando há GPU compatível, CPU quando não há, sem que a instalação falhe.

## Requirements

### Requirement: Build CUDA de torch no Python embutido
A instalação das dependências do ComfyUI SHALL instalar os wheels CUDA de torch e torchvision quando o perfil de recursos da máquina apresenta GPU NVIDIA com driver compatível, e os wheels CPU caso contrário. A escolha SHALL ser uma função pura sobre o perfil de recursos, injetável em teste.

#### Scenario: Máquina com GPU compatível (teste automatizado)
- **WHEN** a instalação de dependências do ComfyUI roda com um perfil de recursos que tem GPU NVIDIA compatível
- **THEN** os wheels CUDA de torch/torchvision são instalados e `torch.cuda.is_available()` responde true no Python embutido

#### Scenario: Máquina sem GPU (teste automatizado)
- **WHEN** a instalação roda sem GPU no perfil de recursos
- **THEN** os wheels CPU são instalados (comportamento de hoje) e o probe de dependências passa

### Requirement: Fallback para CPU nunca falha a instalação
Quando a detecção de GPU/driver falhar ou não houver wheel CUDA compatível com o driver, a instalação SHALL continuar com o build CPU e reportar em pt-BR que a GPU ficou desativada; a ação "Instalar" SHALL NOT falhar por causa disso.

#### Scenario: Driver incompatível (teste automatizado)
- **WHEN** a instalação roda com GPU no perfil mas sem nenhum wheel CUDA compatível com o driver
- **THEN** o build CPU é instalado, o probe de dependências passa e a mensagem em pt-BR explica que a GPU ficou desativada

#### Scenario: Indicação de CUDA no painel (verificação na tela)
- **WHEN** o usuário abre a tela Ferramentas após instalar em máquina com GPU
- **THEN** o card do ComfyUI indica, à parte do status de instalação, se o torch ativo usa CUDA

### Requirement: Inventário real de GPU via nvidia-smi
A fonte padrão de recursos SHALL listar as GPUs NVIDIA (nome, VRAM total e livre) e o driver (versão + CUDA UMD) usando `nvidia-smi`. Quando o binário não existir ou a chamada falhar, a fonte SHALL devolver lista vazia e driver ausente, sem lançar exceção (as demais fontes do perfil — CPU/RAM — continuam funcionando).

#### Scenario: GPU NVIDIA detectada (teste automatizado)
- **WHEN** a máquina tem `nvidia-smi` que lista uma GPU NVIDIA com VRAM total e livre
- **THEN** o perfil de recursos mostra a GPU com os valores e o driver com o CUDA UMD, sem a variável `GANGOY_FAKE_GPS`

#### Scenario: Sem nvidia-smi ou chamada com erro (teste automatizado)
- **WHEN** o `nvidia-smi` não existe no PATH ou o spawn falha
- **THEN** a lista de GPUs fica vazia, o driver fica ausente e nenhuma exceção escapa para o chamante
