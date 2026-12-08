# Spec Delta

## MODIFIED Requirements

### Requirement: Catálogo de modelos com estado de instalação
`GET /api/modelos/catalogo` SHALL devolver os modelos conhecidos com `id`, `nome`, `tipo`
(`checkpoint` | `diffusion_model` | `text_encoder` | `vae` | `lora`), `arquivo`, `tamanho_bytes`, `url`,
`descricao` (o efeito, em pt-BR), `licenca`, `gatilho` (nas LoRAs, a palavra que ativa o estilo; senão nulo) e
`estado` (`instalado` | `ausente` | `baixando`). Cada tipo SHALL ter sua pasta em
`ferramentas/comfyui/models/` (`lora` em `loras`); o modelo é `instalado` quando o arquivo está nela com o tamanho do
catálogo. O catálogo SHALL conter pelo menos um checkpoint SDXL e só modelos com licença aberta.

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

#### Scenario: LoRA de estilo no catálogo (teste automatizado)
- **WHEN** o cliente lê o catálogo
- **THEN** há checkpoints de imagem e LoRAs com `descricao`, `licenca` preenchidas, e a LoRA de render 3D traz `gatilho` "3d style" e a pasta `models/loras`

### Requirement: Seção Modelos na tela Sistema
A tela Sistema SHALL ter a seção "Modelos" listando o catálogo em grupos (Checkpoints de imagem e Estilos; os pesos de vídeo seguem na seção de pesos de movimento), com nome, descrição, tamanho legível,
estado (`chip_status`) e o botão "Instalar" nos ausentes. Durante o download SHALL mostrar
barra de progresso com porcentagem e bytes; ao concluir, o item SHALL passar a
"instalado" sem recarregar a página; no erro, SHALL mostrar a mensagem e a sugestão.

#### Scenario: Instalar pela tela (teste automatizado)
- **WHEN** o componente recebe eventos `modelo_progresso` simulados após o clique em "Instalar"
- **THEN** a barra mostra a porcentagem e, no evento `concluido`, o chip vira "instalado"

#### Scenario: Download real visível (verificação na tela)
- **WHEN** o usuário clica "Instalar" no checkpoint SDXL em Sistema › Modelos
- **THEN** a barra avança com bytes reais e, no fim, o item aparece como instalado

#### Scenario: Grupos e descrição (teste automatizado)
- **WHEN** a seção recebe o catálogo com checkpoints, LoRAs e os pesos de vídeo
- **THEN** os checkpoints e as LoRAs aparecem nos seus grupos, com a descrição abaixo do nome, e os pesos de vídeo ficam fora dos grupos
