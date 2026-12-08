# Proposal

## Why
Revisão geral do código implementado (todos os 13 changes arquivados) encontrou 2 bugs e 2 riscos de maior impacto:
1. **LoRA ignorado** (`backend/modulos/workflow_comfyui.ts:72-83,130-141`): os nós `LoraLoader` (11 no text2img, 27 no img2vid) são criados, mas nenhum nó consome a saída — KSampler e CLIPTextEncode continuam apontando para o checkpoint loader, então o estilo LoRA nunca chega ao render.
2. **C-10 morto em produção** (`backend/servidor.ts:710-715`): `parar()` fecha servidor e banco sem chamar `ao_fechar_aplicacao` (`fila_jobs.ts:97`), e o bloco CLI (`servidor.ts:818-824`) não registra SIGINT/SIGTERM — jobs `executando` só viram `interrompido` nos testes.
3. **EPIPE derruba o servidor** (`backend/modulos/servico_tts.ts:53`): `filho.stdin.write/end` sem handler de `error`; se o Python morrer antes de ler o stdin, o erro não tratado lança e mata o processo Node.
4. **Catch vazio** (`backend/modulos/instalar_ferramentas.ts:327-331`): `garantir_path_comfyui_real` engole TODO erro do `editar_pth` — instalação reporta ok e o ComfyUI não arranqueia depois (sem `..\comfyui` no `_pth`).

## What Changes
- Conectar a saída do `LoraLoader` aos nós que a consomem nos dois workflows; no img2vid, criar também o nó de prompt negativo separado (hoje `negative` aponta para o próprio nó positivo).
- `parar()` chamar `ao_fechar_aplicacao` antes de fechar o banco; o bloco CLI registrar SIGINT/SIGTERM chamando `parar()`.
- Guardar `filho.stdin` contra `error` no TTS (o `close` já resolve o resultado em pt-BR).
- O catch do `garantir_path_comfyui_real` só omitir a edição quando o erro for o "Nenhum pythonXX._pth" do `editar_pth`; demais erros propagam.

## Capabilities
### New Capabilities
(nenhuma — `skip_specs: true`: os quatro alinham a implementação a comportamentos já especificados — estilo LoRA no render F2, C-10 na spec de fila, "nunca lança / erro em pt-BR" no TTS, e "omite sem falhar a instalação" no ComfyUI)

### Modified Capabilities
(nenhuma)

## Fora de escopo
- Os 7 riscos restantes da revisão (timeout de download, HTTP 204, CRLF no concat, typo `127.0.1`, transação no enredo, rollback otimista nas telas).
- Alterar textos de prompt, nomes de nós ou parâmetros de geração dos workflows.

## Impact
- Código: `workflow_comfyui.ts`, `servidor.ts`, `servico_tts.ts`, `instalar_ferramentas.ts`.
- Testes: `workflow_comfyui.test.ts`, testes de servidor (padrão dos existentes que chamam `parar()`), `servico_tts.test.ts` (se existir, senão novo), `instalar_ferramentas.test.ts`.
