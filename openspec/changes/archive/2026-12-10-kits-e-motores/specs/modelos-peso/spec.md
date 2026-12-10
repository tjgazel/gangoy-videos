## REMOVED Requirements

### Requirement: Catálogo de modelos com estado de instalação
**Reason**: `GET /api/modelos/catalogo` sai do app; os pesos são mostrados e instalados por kit, e o catálogo de checkpoints e LoRAs SDXL deixa de existir.
**Migration**: Use `GET /api/kits` (requisitos "Kits do catálogo" e "Estado do kit" da spec `kits-modelos`).

### Requirement: Instalação de modelo com progresso
**Reason**: `POST /api/modelos/:id/instalar` sai do app; a instalação passa a ser por kit.
**Migration**: Use `POST /api/kits/:id/instalar` (requisito "Instalar kit" da spec `kits-modelos`).

### Requirement: Instalação idempotente
**Reason**: Não há mais instalação de modelo avulso; a instalação do kit baixa só os arquivos que faltam.
**Migration**: Ver o requisito "Instalar kit" da spec `kits-modelos`.

### Requirement: Seção Modelos na tela Sistema
**Reason**: A tela Sistema deixa de repetir os modelos; a instalação passa a ser por kit, na tela Modelos.
**Migration**: Use a tela Modelos (requisito "Tela Modelos por kit" da spec `kits-modelos`). A tela Sistema mostra as placas (spec `instancias-comfyui`).
