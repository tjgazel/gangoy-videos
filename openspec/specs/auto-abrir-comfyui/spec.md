# auto-abrir-comfyui Specification

## Purpose
Traga o ComfyUI ao ar automaticamente no boot do backend, sem conflito com instância já ativa, sem tocar no fluxo de instalação do painel e sem violar a regra de que ComfyUI e Ollama não usam a GPU simultaneamente.

## Requirements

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

### Requirement: Coexistência com o Ollama na mesma GPU
O ComfyUI iniciado automaticamente SHALL respeitar a regra de que o uso do ComfyUI e do Ollama não ocorre simultaneamente na GPU: em repouso o processo NÃO SHALL ocupar VRAM (o modelo só carrega em execução), e o auto-início SHALL lançar o ComfyUI com o cache de modelo entre prompts desligado, para que a VRAM liberte após cada render e os jobs do LLM local não fiquem bloqueados. A serialização em si continua por conta da fila (1 job por GPU) e do `keep_alive: 0` do Ollama.

#### Scenario: ComfyUI em repouso não bloqueia o LLM (teste automatizado)
- **WHEN** o backend auto-iniciou o ComfyUI e, sem nenhum render em andamento, um job de enredo via Ollama roda na mesma GPU
- **THEN** o job do Ollama executa sem conflito de VRAM causado pelo ComfyUI em repouso

#### Scenario: VRAM liberada entre renders (teste automatizado)
- **WHEN** um job de render concluiu e o ComfyUI segue no ar
- **THEN** o ComfyUI não retém o modelo em VRAM (cache entre prompts desligado no lançamento), e o próximo job do Ollama na mesma GPU executa sem descarregar nada do ComfyUI

### Requirement: Sem auto-início em máquina sem GPU
Quando o perfil de recursos não apresenta GPU utilizável (classe de movimento `indisponivel` na matriz de sugestões), o auto-início SHALL NOT lançar o ComfyUI — o app roda com LLM local e um ComfyUI em CPU competiria com ele — e o painel Ferramentas SHALL explicar em pt-BR por que o ComfyUI não inicia sozinho.

#### Scenario: Máquina sem GPU (teste automatizado)
- **WHEN** o backend inicia e o perfil de recursos não tem GPU utilizável
- **THEN** o auto-início não lança nenhum processo e o painel exibe a explicação em pt-BR

### Requirement: Encerramento do ComfyUI lançado pela API
Quando a API para, ela SHALL encerrar a árvore de processos do ComfyUI que ela mesma lançou nesta execução. Um ComfyUI que já estava ativo antes (health check respondendo no boot) SHALL NOT ser encerrado. O Ollama SHALL NOT ser encerrado em nenhum caso.

#### Scenario: ComfyUI lançado pela API (teste automatizado)
- **WHEN** o auto-início lançou o ComfyUI (PID registrado) e a API para
- **THEN** o encerrador falso recebe o PID uma vez

#### Scenario: ComfyUI já ativo (teste automatizado)
- **WHEN** o ComfyUI já respondia no boot (nada foi lançado) e a API para
- **THEN** o encerrador falso não é chamado

#### Scenario: Fechar o app encerra o ComfyUI (verificação na tela)
- **WHEN** o app empacotado lançou o ComfyUI e o usuário fecha o app
- **THEN** `netstat -ano | findstr 8188` não mostra nada ouvindo
