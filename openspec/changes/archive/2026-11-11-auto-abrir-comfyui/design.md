# Design — auto-abrir-comfyui

## D-1 · Hook no `iniciar()` do backend, não no Electron
**Decisão:** o auto-launch roda no backend, logo depois de o API dar listen com sucesso (em `iniciar_servidor`, `backend/servidor.ts`). O main do Electron só abre a janela; o backend é o núcleo do programa ("carregar o programa").
**Alternativa descartada:** lançar a partir do main do Electron — exigiria fazer o Electron spawnar o backend no app empacotado (hoje nada disso existe) e os testes precisariam de Electron.

## D-2 · Sem conflito = health check antes do spawn, sem lockfile
**Decisão:** reutiliza `verificar_saude()` (GET `/system_stats`, timeout curto). Se responde → no-op. Se não responde → spawn. Um processo respondendo em `:8188` é, por definição, a instância ativa.
**Alternativa descartada:** lockfile/pidfile em `ferramentas/` — arquivo órfão após crash bloquearia lançamentos legítimos.

## D-3 · O processo lançado sobrevive à saída do app, desde que com cache desligado
**Decisão:** o filho é lançado com `spawn(..., { detached: true, stdio: 'ignore' })` e `unref()`; quando o backend sai, o ComfyUI continua no ar. A sobrevivência é segura porque o cache de modelo entre prompts fica desligado (D-6): ao reabrir o app, o ComfyUI já ativo não está segurando VRAM do último render, e o auto-início o trata como instância ativa (no-op).
**Alternativa descartada:** matar o filho na saída do app — um render em andamento morreria junto com a UI; se o build do ComfyUI em `ferramentas/comfyui/` não tiver flag de cache, a decisão vira "matar na saída" (revisar na implementação).

## D-4 · Spawn com o Python embutido, cwd no repo
**Decisão:** `spawn(<ferramentas/python/python.exe>, ['main.py'], { cwd: '<ferramentas/comfyui>', detached: true, stdio: 'ignore' })`, somente quando `comfyui_repo_presente()` e `comfyui_deps_ok()` (probes já existentes em `ferramentas.ts`) passam e o Python embutido existe.
**Alternativa descartada:** `pythonw` ou serviço do Windows — superfície nova e específica de SO sem ganho.

## D-5 · Função `auto_ligar_comfyui(probes)` com espera e probes injetáveis
**Decisão:** nova função em `servico_comfyui.ts` que recebe probes (`saude`, `repo_presente`, `deps_ok`, `iniciar_processo`, `aguardar_ms`) — padrão do projeto, testes usam fakes, sem mock de fetch. Loop de `saude()` a cada 500 ms, até 60 s (subida fria do ComfyUI é lenta); no timeout devolve `{ ligado: false, motivo: 'timeout' }`. `iniciar_servidor` aceita `opcoes.auto_iniciar_comfyui` (probes ou `false`); o CLI ativa por padrão, os testes injetam fakes explícitos.
**Alternativa descartada:** deixar `iniciar()` bloquear indefinidamente — se o ComfyUI não subir, a API precisa seguir no ar (jobs de render já tratam o ComfyUI ausente com mensagem em pt-BR).

## D-6 · Coexistência com o Ollama: repouso sem VRAM + cache desligado
**Contexto (regra de fundação, docs/001-fundacao D-6/C-12):** o app roda com LLM local (Ollama) e ComfyUI e Ollama não usam a GPU ao mesmo tempo; a fila já serializa (1 job por GPU) e o Ollama descarrega via `keep_alive: 0` quando um job de render precisa de VRAM.
**Decisão:** o auto-início não quebra essa regra porque (a) o ComfyUI em repouso não carrega modelo — a VRAM só ocupa durante um prompt, que roda como job na fila; (b) o spawn inclui a flag que desliga o cache de modelo entre prompts (ex.: `--cache-none`), para o VRAM liberar depois de cada render e o próximo job do Ollama não encontrar o modelo do ComfyUI ainda na memória. A flag exata é conferida contra o build em `ferramentas/comfyui/` na implementação (não chutar).
**Alternativa descartada:** deixar o cache padrão ligado — depois de um render o modelo ficaria retido em VRAM e os jobs do LLM na mesma GPU ficariam lentos ou falhariam; exatamente o conflito que a regra de fila tenta evitar, mas que a fila não resolve (ela só serializa jobs, não descarrega um processo que não é job).

## D-7 · Sem auto-início em máquina sem GPU
**Decisão:** o auto-início consulta a matriz de sugestões (função pura já existente, C-4): se a classe de movimento é `indisponivel` (sem GPU utilizável), não lança — o ComfyUI em CPU competiria com o Ollama local por CPU/RAM, e o modo movimento real não é usável de qualquer forma. O probe injetável devolve a classe; o painel explica em pt-BR.
**Alternativa descartada:** lançar mesmo assim em CPU — o usuário "nunca mais abre o ComfyUI manualmente", mas pagaria um processo pesado inútil em máquinas sem GPU.
