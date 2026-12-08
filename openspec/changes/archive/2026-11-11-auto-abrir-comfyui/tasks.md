# Tasks

## 1. Auto-início: no-op e falha sem launch (D-2, D-5)
- [x] 1.1 Teste em `testes/auto_ligar_comfyui.test.ts` (novo) com probes fake: (a) `saude()=true` → devolve `{ ligado: true }` sem chamar `iniciar_processo`; (b) `repo_presente()=false` → devolve `{ ligado: false, motivo: 'repo' }` sem chamar `iniciar_processo`. Rode (falha), implemente `auto_ligar_comfyui` em `backend/modulos/servico_comfyui.ts`, confira o teste passando. (Cobre os cenários "ComfyUI já ativo" e "Repo ausente".)

## 2. Auto-início: lança e aguarda (D-4, D-5, D-6)
- [x] 2.1 Teste: `saude()=false`, `repo_presente()=true`, `deps_ok()=true`, `iniciar_processo` fake que faz `saude()` passar a responder na segunda verificação → devolve `{ ligado: true }` após a espera; e `iniciar_processo` que nunca faz responder (timeout pequeno injetado via `aguardar_ms`) → devolve `{ ligado: false, motivo: 'timeout' }`. A chamada de `iniciar_processo` deve receber argumentos com a flag que desliga o cache de modelo entre prompts (D-6) — o teste assevera essa flag nos argumentos. Rode (falha), implemente o loop de espera + os argumentos de spawn, confira passando. (Cobre os cenários "ComfyUI inativo com repo instalado", "Timeout de subida" e "VRAM liberada entre renders".)
- [x] 2.2 Teste: probe de classe de movimento devolvendo `indisponivel` → `auto_ligar_comfyui` devolve `{ ligado: false, motivo: 'sem_gpu' }` sem chamar `iniciar_processo`. Rode (falha), implemente a consulta à matriz (função pura existente, injetável), confira passando. (Cobre o cenário "Máquina sem GPU".)

## 3. Hook no boot do backend (D-1, D-5)
- [x] 3.1 Teste: `iniciar_servidor({ auto_iniciar_comfyui: <fakes com saude()=false> })` → o servidor sobe e `auto_ligar_comfyui` é chamado (fake registrado); `iniciar_servidor({ auto_iniciar_comfyui: false })` → não é chamado. Rode (falha), ligue o hook em `iniciar_servidor` de `backend/servidor.ts`, confira passando. (Cobre o requisito "Auto-início do ComfyUI no carregamento".)

## 4. Status de instalação no painel Ferramentas (ferramentas-ollama MODIFIED)
- [x] 4.1 Teste em `testes/ferramentas.test.ts` (estender): ComfyUI com repo + dependências ok e `:8188` sem responder → status `ok` com estado de execução "pronto para iniciar no boot"; repo ou dependências faltando → `ausente` com o botão Instalar, independentemente da porta. Rode (falha), ajuste o status do ComfyUI em `backend/modulos/ferramentas.ts` (chip = instalação via `comfyui_repo_presente` + `comfyui_deps_ok`; execução reportada à parte via `comfyui_saude`) e a mensagem "ausente" (de "inicie manualmente" para a explicação do boot; em máquina sem GPU, a explicação do D-7). Confira passando. (Cobre os cenários "ComfyUI instalado mas não ativo", "ComfyUI ausente só quando repo ou dependências faltam" e a mensagem do painel.)

## 5. Verificação final
- [x] 5.1 Rode a suíte completa (`npm test`) e o typecheck; verifique na tela os cenários "ComfyUI já ativo" (ComfyUI no ar, reinicia a API, só um `main.py` em execução) e "ComfyUI em repouso não bloqueia o LLM" (auto-iniciado, geram um enredo via Ollama na mesma GPU e o job conclui sem conflito).
