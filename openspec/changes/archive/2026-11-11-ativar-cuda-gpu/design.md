# Design — ativar-cuda-gpu

## D-1 · Seleção de wheels pelo perfil de recursos, função pura
**Decisão:** `escolher_build_torch(perfil) → 'cpu' | 'cuda'` lê o perfil de recursos existente (nome/VRAM por GPU, C-3) e o driver detectado (`nvidia-smi`, D-5) para escolher o índice de wheels CUDA correspondente; a função é pura e injetável, como a matriz de sugestões.
**Alternativa descartada:** instalar o wheel CUDA sempre — em máquina sem GPU gasta GB à toa e quebra o boot do ComfyUI.

## D-2 · Fallback para CPU, nunca falha
**Decisão:** qualquer falha na detecção ou incompatibilidade de driver → build CPU + mensagem em pt-BR no painel; `comfyui_deps_ok` continua passando.
**Alternativa descartada:** marcar a instalação como `falha` sem driver compatível — o ComfyUI roda bem em CPU; falta aceleração, não a ferramenta.

## D-4 · Detecção real de GPU via nvidia-smi (pré-requisito da escolha de wheels)
**Decisão:** `fonte_sistema.listar_gpus` deixa de ser stub vazio e executa `nvidia-smi --query-gpu=name,memory.total,memory.free,driver_version --format=csv,noheader,nounits`; a lista de GPUs é a fonte mais robusta (uma linha por placa, `MiB`→`GB` em `interpretar_nvidia_smi`, linhas malformadas ignoradas). **O CSV NÃO contém o CUDA UMD** — ele aparece só no **banner do `nvidia-smi` puro** (linha `| NVIDIA-SMI 621.01   KMD Version: 621.01   CUDA UMD Version: 13.5 |`). Por isso o driver vem de um segundo spawn, do `nvidia-smi` puro, interpretado pela função pura `interpretar_banner_smi(texto) → { versao, cuda_umd } | null`: a versão do driver vem de `NVIDIA-SMI <versao>` e o `cuda_umd` de `CUDA UMD Version: <x.y>` (ausente → `null`); banner ausente → `null`. Uso de **duas fontes** (CSV + banner) em vez de uma única é proposital: o CSV é estável e testável linha a linha, enquanto o banner é o único lugar onde o UMD existe; e usar o banner para a versão também evita divergir entre a 4ª coluna do CSV e o banner. **Spawn:** `execFileSync` do `node:child_process` com `timeout: 5000` — a interface `FonteRecursos` é síncrona e as rotas/probes chamam `listar_gpus`/`informar_driver` sem `await`, então `execFile` assíncrono mudaria o contrato e vazaria para `rotas/recursos.ts` e nos fakes dos testes. O runner é **injetável** (`injetar_spawner`) e o inventário é **lido uma única vez por processo** (cache em memória + `reset_cache` para teste), porque `nvidia-smi` é lento (centenas de ms) e bloquear o loop só na 1ª leitura é aceitável. Sem `nvidia-smi` no PATH ou spawn falhando (timeout incluído) → lista vazia + driver `null`, nunca lança (fallback D-2).
**Alternativa descartada:** (1) WMI (`Win32_VideoController`) — não expõe VRAM livre em tempo real nem a versão CUDA UMD do driver; o `nvidia-smi` já é a fonte canônica do próprio ComfyUI. (2) Extrair banner + GPUs do texto completo de um único `nvidia-smi` puro — acoplaria a lista de GPUs a um formato de tabela ASCII frágil; o CSV `--query-gpu` é a fonte correta para `listar_gpus`.

## D-5 · Índice de wheels pelo CUDA UMD do driver
**Decisão:** `escolher_build_torch(perfil)` compara o CUDA UMD do driver com a lista de índices CUDA suportados (`cu128`…`cu134`, conforme `download.pytorch.org/whl/`): usa o MAIOR índice cuja versão é menor ou igual ao UMD (ex.: UMD 13.5 → `cu134`); UMD abaixo do menor índice suportado (ex.: 12.0) → `'cpu'`. Sem driver detectado ou sem GPU → `'cpu'`.
**Alternativa descartada:** pinar sempre o índice mais novo — em driver antigo o torch CUDA não carrega e o boot do ComfyUI quebra.

## D-3 · Ollama fora de escopo de propósito
**Decisão:** o binário do Ollama já usa a GPU NVIDIA nativamente, e o `keep_alive: 0` (spec `ferramentas-ollama`) já descarrega o modelo para liberar VRAM aos renders. Só o torch precisa mudar.
**Alternativa descartada:** tocar no serviço Ollama nesta change — duplicaria trabalho já especificado.
