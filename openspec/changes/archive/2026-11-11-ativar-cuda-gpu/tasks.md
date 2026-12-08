# Tasks

## 0. Detecção real de GPU via nvidia-smi (D-4)
- [x] 0.1 Teste em `testes/perfil_recursos.test.ts` (ampliar o arquivo existente ou criar) para `interpretar_nvidia_smi(csv)`: saída real de 2 GPUs → array com nome/VRAM total/livre; csv vazio → `[]`; linha malformada → ignorada. E `interpretar_driver_smi`: "621.01,13.5" → driver com cuda_umd "13.5"; sem cuda → cuda_umd nulo. Rode (falha), implemente as funções puras em `backend/modulos/perfil_recursos.ts`, confira passando.
- [x] 0.2 Implemente `fonte_sistema.listar_gpus` real (spawn de `nvidia-smi --query-gpu=name,memory.total,memory.free,driver_version --format=csv,noheader,nounits`, timeout curto, cache em memória) e o campo `driver` no perfil. Teste com runner de spawn fake: saída válida → perfil com GPUs + driver; spawn falha (sem nvidia-smi) → `[]` e sem exceção. Ajuste `fonte_recursos_dev` (servidor.ts) e qualquer construtor de perfil nos testes existentes para o novo formato. Rode a suíte de perfil + typecheck. (Cobre "Máquina sem nvidia-smi" e o fim da dependência do fake no boot.)

## 1. Função pura de seleção de build (D-1, D-2)
- [x] 1.1 Teste em `testes/build_torch.test.ts` (novo) para `escolher_build_torch(perfil)`: perfil com GPU NVIDIA + driver com UMD 13.5 → `'cuda'`; sem GPU → `'cpu'`; GPU sem driver detectado → `'cpu'`; UMD abaixo do menor índice suportado (ex.: 12.0) → `'cpu'`. E para `indice_wheels_cuda(cuda_umd)` (D-5): "13.5" → "cu134"; "12.8" → "cu128"; "12.0" → nulo. Rode (falha), implemente as funções puras (em `backend/modulos/instalar_ferramentas.ts` ou módulo próprio), confira passando. (Cobre os cenários "Máquina sem GPU" e "Driver incompatível" e a escolha de "Máquina com GPU compatível".)

## 2. Instalação usa o build escolhido (D-1)
- [x] 2.1 Teste: `instalar_comfyui` com perfil fake de GPU → o comando de pip leva o índice de wheels CUDA; sem GPU → índice CPU (comportamento atual). Rode (falha), ajuste a instalação de dependências em `backend/modulos/instalar_ferramentas.ts`, confira passando. (Cobre o cenário "Máquina com GPU compatível".)

## 3. Probe reporta CUDA + fallback em pt-BR (D-2)
- [x] 3.1 Teste: `comfyui_deps_ok` em torch CPU devolve o sub-status "CUDA: desativado" com a mensagem em pt-BR; em torch CUDA → "CUDA: ativo". Ajuste o probe em `backend/modulos/ferramentas.ts` e o card do painel para exibir a indicação à parte do status de instalação. Rode a suíte de ferramentas. (Cobre o cenário "Indicação de CUDA no painel".)

## 4. Verificação final
- [x] 4.1 Rode a suíte completa (`npm test`) e o typecheck; em máquina com GPU, verifique na tela o `torch.cuda.is_available()` true no Python embutido e a GPU visível no `/system_stats` do ComfyUI (sem GPU, documente o fallback em pt-BR). · prova 2026-11-11: suíte 287/287 + typecheck limpo; `torch 2.15.0+cu134` `cuda_available True` (2 GPUs); `/system_stats` do ComfyUI `type=cuda` RTX 5070 Ti 15,9 GB; `/api/ferramentas` `comfyui torch_cuda=true`. Durante a verificação, descoberto bug pré-existente de boot: o `python311._pth` do Python embutido não incluía o repo do ComfyUI (`.` resolve para a pasta do Python, não o cwd), então o `main.py` não achava `comfy` e o auto-início sempre dava `timeout` — ver `comfyui-boot-pth`.
