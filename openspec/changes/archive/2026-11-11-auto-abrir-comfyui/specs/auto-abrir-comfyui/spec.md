# Spec Delta

## Purpose
Traga o ComfyUI ao ar automaticamente no boot do backend, sem conflito com instância já ativa, sem tocar no fluxo de instalação do painel e sem violar a regra de que ComfyUI e Ollama não usam a GPU simultaneamente.

## ADDED Requirements

### Requirement: Auto-início do ComfyUI no carregamento
Ao iniciar o backend, o sistema SHALL tentar deixar o ComfyUI ativo em `127.0.0.1:8188`: se o health check já responde, não faz nada (nenhum novo processo); se não responde e o repo está instalado em `ferramentas/comfyui/` com as dependências ok, lança o processo com o Python embutido e aguarda a resposta do health check com timeout. Com o repo ausente, o sistema SHALL NOT lançar nada. O auto-início SHALL NOT criar conflito com instância já ativa na porta.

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
