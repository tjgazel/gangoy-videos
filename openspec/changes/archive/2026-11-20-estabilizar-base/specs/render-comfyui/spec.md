## MODIFIED Requirements

### Requirement: Detecção do ComfyUI
O sistema SHALL detectar se o ComfyUI responde em `localhost:8188` e SHALL reportar status "presente" ou "ausente". A instalação do ComfyUI em `ferramentas/comfyui/` é feita pelo app, pelo botão "Instalar" do painel Ferramentas, conforme a spec `ferramentas-ollama`; o início automático no carregamento é governado pela spec `auto-abrir-comfyui`.

#### Scenario: ComfyUI ausente (F2, teste automatizado)
- **WHEN** o sistema verifica a saúde do ComfyUI e o endpoint não responde
- **THEN** o status retornado é "ausente"

#### Scenario: ComfyUI presente (F2, teste automatizado)
- **WHEN** o sistema verifica e `localhost:8188` responde
- **THEN** o status retornado é "presente"
