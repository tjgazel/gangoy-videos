# Change: ativar CUDA/GPU no Python embutido

## Why
O torch instalado no Python embutido é CPU-only (`torch.cuda.is_available()` = `False`): o render com movimento real (ComfyUI) e o LLM local rodam em CPU mesmo em máquina com NVIDIA GPU. A matriz de `recursos-gpu` já detecta VRAM e recomenda classes por placa — só falta a parte que de fato usa a GPU.

## What changes
- A instalação das dependências do ComfyUI (`instalar_comfyui`) passa a instalar os wheels **CUDA** de torch/torchvision quando a máquina tem GPU NVIDIA compatível (detecção reutiliza o perfil de recursos existente); sem GPU, mantém o build CPU de hoje.
- Escolha do build como função pura (`escolher_build_torch(perfil)` → `'cpu' | 'cuda'`), injetável para teste.
- A fonte padrão de recursos (`fonte_sistema`) passa a detectar as GPUs NVIDIA reais via `nvidia-smi` (nome, VRAM total/livre) e o driver (versão + CUDA UMD); sem `nvidia-smi` ou com falha, devolve lista vazia (fallback D-2). O perfil ganha o campo do driver para a escolha de wheels. `GANGOY_FAKE_GPS=1` fica como recurso de dev (CI sem GPU).
- Driver incompatível ou detecção falhando → fallback para CPU com mensagem em pt-BR; a ação instalar NUNCA falha por causa disso.
- O ComfyUI detecta o torch CUDA por conta própria (nada muda no lado ComfyUI); o Ollama já usa a GPU NVIDIA nativamente (`keep_alive: 0` já gerencia a VRAM) — fora de escopo.
- O probe `comfyui_deps_ok` passa a reportar, à parte, se o torch ativo é CUDA.

## Fora de escopo
- AMD/ROCm e macOS (Windows primeiro, fundação D-5).
- Atualização de driver ou do próprio CUDA.
- Modelos que não cabem na VRAM (a matriz já avisa "usável em teste").
- Agendamento de uso da GPU (já existe: 1 job por GPU, spec `fila-jobs`).

## Impact
- Spec: `cuda-gpu` (nova, ADDED).
- Código: `backend/modulos/perfil_recursos.ts` (detecção real + driver no perfil), `backend/modulos/instalar_ferramentas.ts` (seleção de wheels), `backend/modulos/ferramentas.ts` (probe) e o card do painel em `frontend/src/telas/ferramentas.vue`.
