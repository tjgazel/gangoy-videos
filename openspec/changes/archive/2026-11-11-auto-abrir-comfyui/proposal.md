# Change: auto-abrir o ComfyUI ao carregar o programa

## Why
Hoje o app detecta o ComfyUI e nunca o inicia (spec `render-comfyui`); quando ele está ausente, a mensagem do painel manda o usuário iniciar manualmente na porta 8188. Requisito do usuário: o ComfyUI deve abrir ao carregar o programa, e se já estiver ativo não pode entrar em conflito.

## What changes
- Novo hook de auto-launch no boot do backend (`iniciar()` em `backend/servidor.ts`): faz o health check em `127.0.0.1:8188` — se responde, **no-op** (sem segundo processo, sem conflito de porta).
- Se não responde e o repo está instalado em `ferramentas/comfyui/` com as dependências ok, o backend lança o Python embutido (`ferramentas/python/python.exe`) rodando `ferramentas/comfyui/main.py` e aguarda a saúde com timeout.
- Repo ausente → não lança nada; o botão "Instalar" do painel Ferramentas continua sendo o caminho.
- **Coexistência com o Ollama (regra de fundação D-6/C-12, docs/001-fundacao):** ComfyUI e Ollama não usam a GPU ao mesmo tempo — a fila já serializa (1 job por GPU) e o Ollama descarrega via `keep_alive: 0`. O auto-launch precisa respeitar isso: o processo em repouso NÃO ocupa VRAM (o modelo só carrega em execução) e o ComfyUI é lançado com cache de modelo entre prompts desligado (ex.: `--cache-none`), para não segurar VRAM entre renders e bloquear os jobs do LLM. Em máquina sem GPU (classe de movimento `indisponivel` na matriz), o auto-início não lança — o LLM local segue sendo a prioridade.
- **Painel Ferramentas:** o chip do ComfyUI passa a refletir o status de **instalação** (repo + dependências, probes já existentes) e não o de ativo; o estado de execução aparece à parte ("ativo em :8188" / "inicia no boot"). Spec `ferramentas-ollama` MODIFIED.
- Spec `render-comfyui` MODIFIED: o app continua sem *instalar* o ComfyUI, mas passa a *iniciá-lo* no boot (governado pela nova spec `auto-abrir-comfyui`).
- Mensagem de status "ausente" do ComfyUI em `ferramentas.ts` passa de "inicie manualmente" para "o app inicia automaticamente no boot".

## Fora de escopo
- Iniciar outras ferramentas automaticamente (Ollama continua manual, D-6).
- Matar o processo do ComfyUI quando o app fecha (decisão D-3 do design; change futura).
- Instalar dependências no boot (responsabilidade do painel).
- CUDA/GPU (change `ativar-cuda-gpu`, planejamento futuro separado).

## Impact
- Specs: `auto-abrir-comfyui` (nova, ADDED), `render-comfyui` (MODIFIED), `ferramentas-ollama` (MODIFIED).
- Código: `backend/servidor.ts`, `backend/modulos/servico_comfyui.ts` (nova função `auto_ligar_comfyui`), `backend/modulos/ferramentas.ts` (mensagem).
- Testes: novos, com probes fake e servidor fake em porta efêmera (padrão do projeto, sem mock de fetch).
