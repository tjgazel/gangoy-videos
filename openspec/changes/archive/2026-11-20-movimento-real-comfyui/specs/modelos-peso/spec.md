# Spec Delta

## MODIFIED Requirements

### Requirement: Catálogo de modelos com estado de instalação
`GET /api/modelos/catalogo` SHALL devolver os modelos conhecidos com `id`, `nome`, `tipo`
(`checkpoint` | `diffusion_model` | `text_encoder` | `vae`), `arquivo`, `tamanho_bytes`, `url` e
`estado` (`instalado` | `ausente` | `baixando`). Cada tipo SHALL ter sua pasta em
`ferramentas/comfyui/models/`; o modelo é `instalado` quando o arquivo está nela com o tamanho do
catálogo. O catálogo SHALL conter pelo menos um checkpoint SDXL.

#### Scenario: Checkpoint ausente (teste automatizado)
- **WHEN** a pasta `models/checkpoints` do ComfyUI não tem o arquivo do catálogo
- **THEN** o item vem com `estado: "ausente"`

#### Scenario: Checkpoint instalado (teste automatizado)
- **WHEN** o arquivo existe no destino com o tamanho do catálogo
- **THEN** o item vem com `estado: "instalado"`

#### Scenario: Arquivo parcial não conta (teste automatizado)
- **WHEN** existe só o arquivo temporário de download, ou o arquivo tem tamanho diferente
- **THEN** o item vem com `estado: "ausente"`

#### Scenario: Pasta por tipo (teste automatizado)
- **WHEN** um item `text_encoder` do catálogo é instalado de um servidor fake
- **THEN** o arquivo final fica em `ferramentas/comfyui/models/text_encoders/`
