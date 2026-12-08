# recursos-gpu Specification

## Purpose
Inventário de GPU/CPU/RAM por GPU, matriz de sugestões de modelos por VRAM livre e dashboard de recursos.

## Requirements

### Requirement: Perfil de recursos por GPU
O sistema SHALL detectar os recursos da máquina por GPU (não agregada) e SHALL retornar, para cada GPU, nome, VRAM total e VRAM livre, além de CPU e RAM. Sem GPU, o sistema SHALL operar em modo CPU com aviso claro.

#### Scenario: Inventário por GPU (C-3, teste automatizado)
- **WHEN** `perfil_recursos` executa sobre um inventário (real ou fake)
- **THEN** retorna nome, VRAM total e VRAM livre por GPU, mais CPU e RAM

### Requirement: Matriz de sugestões por VRAM
O sistema SHALL recomendar, a partir da VRAM livre, a classe de LLM, de imagem e de movimento, por meio de uma função pura.

#### Scenario: Classe recomendada (C-4, teste automatizado)
- **WHEN** a matriz de sugestões avalia uma VRAM livre
- **THEN** retorna a classe recomendada de LLM, imagem e movimento

### Requirement: Dashboard de recursos
O dashboard SHALL exibir as GPUs (nome, total, livre) e as recomendações por classe (`recomendado`, `usavel`, `indisponivel`).

#### Scenario: Recursos e recomendações na tela (C-13, verificação na tela)
- **WHEN** o usuário abre o Dashboard
- **THEN** vê cada GPU com nome, VRAM total e livre, e as recomendações por classe
