# Spec Delta

## MODIFIED Requirements

### Requirement: Auto-início do ComfyUI no carregamento
Ao iniciar, o backend SHALL tentar deixar o ComfyUI ativo em `127.0.0.1:8188`: se o health check responde, não lança nada; senão, com o repo em `ferramentas/comfyui/` e as dependências ok, lança o processo com o Python embutido na GPU do ComfyUI da configuração (padrão `0`, na ordem do `nvidia-smi`) e aguarda o health check com timeout. Com o repo ausente SHALL NOT lançar nada, nem conflitar com instância já ativa na porta.

#### Scenario: ComfyUI já ativo (teste automatizado)
- **WHEN** o backend inicia e `127.0.0.1:8188` já responde ao health check
- **THEN** o auto-início não faz nada: nenhum novo processo é lançado e o health check continua respondendo

#### Scenario: ComfyUI inativo com repo instalado (teste automatizado)
- **WHEN** o backend inicia, `:8188` não responde, e o repo está presente com as dependências ok
- **THEN** o backend lança o processo do ComfyUI com o Python embutido e, quando ele responde ao health check, considera-o pronto

#### Scenario: Repo ausente (teste automatizado)
- **WHEN** o backend inicia e o repo em `ferramentas/comfyui/` não existe
- **THEN** o auto-início não faz nada e o painel Ferramentas continua exibindo o "Instalar" como caminho para obter o ComfyUI

#### Scenario: Timeout de subida (teste automatizado)
- **WHEN** o backend lançou o ComfyUI e ele não respondeu dentro do timeout
- **THEN** o auto-início registra a falha sem novas tentativas e o painel Ferramentas passa a reportar o ComfyUI ausente

#### Scenario: GPU configurada (teste automatizado)
- **WHEN** a configuração define a GPU do ComfyUI como `1` e o auto-início lança o processo
- **THEN** os argumentos incluem `--cuda-device 1` e o ambiente traz `CUDA_DEVICE_ORDER=PCI_BUS_ID`
