# config-central Specification

## Purpose
Centralizar portas, URLs e caminhos do backend num único módulo lido do ambiente, para o mesmo código rodar no repositório e no app instalado.

## Requirements

### Requirement: Configuração única do backend
O backend SHALL obter portas, URLs do Ollama e do ComfyUI, caminhos (raiz do app, `ferramentas/`, Python, migrations, workspace padrão), token e origens permitidas de um único módulo de configuração. Caminhos, token e origens SHALL poder vir de variáveis `GANGOY_*` do ambiente e, sem elas, usar o padrão de dev relativo ao diretório atual. O servidor SHALL aceitar a configuração injetada.

#### Scenario: Padrões de dev (teste automatizado)
- **WHEN** a configuração é carregada com ambiente vazio e diretório `D:\repo`
- **THEN** `dir_ferramentas` é `D:\repo\ferramentas`, `caminho_python` é `D:\repo\ferramentas\python\python.exe`, `porta_api` é 8787 e `token` é nulo

#### Scenario: App instalado (teste automatizado)
- **WHEN** a configuração é carregada com `GANGOY_RAIZ_APP` apontando para a pasta de instalação
- **THEN** `dir_ferramentas` e `caminho_python` ficam dentro dessa pasta, qualquer que seja o diretório atual

#### Scenario: Origens do ambiente (teste automatizado)
- **WHEN** `GANGOY_ORIGENS=app://gangoy`
- **THEN** `origens_permitidas` é exatamente `["app://gangoy"]`

### Requirement: Nenhum caminho ou porta fora da configuração
O código do backend SHALL NOT usar `process.cwd()`, as portas `8188` e `11434` nem o caminho `python.exe` fora do módulo de configuração.

#### Scenario: Varredura do backend (teste automatizado)
- **WHEN** o teste varre `backend/` procurando `process.cwd()`, `8188`, `11434` e `python.exe` fora de `backend/nucleo/config.ts`, ignorando comentários
- **THEN** nenhuma ocorrência é encontrada

### Requirement: Pasta de dados do app
O `Config` SHALL ter `dir_dados`, lido de `GANGOY_DIR_DADOS`, ou `raiz_app/dados` quando a variável não existe. O ponteiro do workspace SHALL ser lido e gravado só a partir desse caminho.

#### Scenario: Padrão e variável (teste automatizado)
- **WHEN** `carregar_config` roda sem a variável e, depois, com `GANGOY_DIR_DADOS`
- **THEN** o primeiro caso devolve `<raiz_app>/dados` e o segundo devolve o valor da variável
