# Tasks

## 1. LoRA nos workflows (D-1)
- [x] 1.1 Em `testes/workflow_comfyui.test.ts`, teste: com `lora` no text2img, `montar_workflow_imagem` devolve `8.inputs.model === ['11',0]`, `6.inputs.clip === ['11',1]` e `7.inputs.clip === ['11',1]`; sem `lora`, os mesmos campos continuam `['10',0]`/`['10',1]` (nó 11 ausente). Rode (falha — o re-wiring não existe), implemente a conexão na `montar_workflow_imagem` de `backend/modulos/workflow_comfyui.ts` e confira a suíte + typecheck passando.
- [x] 1.2 Idem no img2vid: com `lora`, `28.inputs.model === ['27',0]`, `26.inputs.clip === ['27',1]` e `28.inputs.negative` aponta para um NOVO nó de prompt negativo (id 29, CLIPTextEncode com texto vazio, `clip` vindo do 27 ou do 20 sem lora) — nunca para o próprio nó positivo 26; sem `lora`, `28.inputs.model === ['20',0]` e `26.inputs.clip === ['20',1]`. Rode (falha), implemente na `montar_workflow_video` e confira suíte + typecheck.

## 2. Shutdown C-10 (D-2)
- [x] 2.1 Em um teste de servidor existente (padrão dos que chamam `inst.parar()`), crie um job `executando` no banco de teste e, depois de `inst.iniciar()` + `inst.parar()`, confira que o job está `interrompido` (hoje o `parar()` não chama `ao_fechar_aplicacao` — o teste falha). Implemente: `parar()` em `backend/servidor.ts` chama `ao_fechar_aplicacao(banco)` antes de `banco.close()`, e o bloco CLI registra SIGINT/SIGTERM chamando `parar()` + `process.exit(0)` (reentrante: segundo sinal sai à força). Confira suíte + typecheck.

## 3. EPIPE no stdin do TTS (D-3)
- [x] 3.1 Teste (na suíte de TTS existente ou em `testes/servico_tts.test.ts`): injete um filho fake no `chamar_python` cujo `stdin` emite `error` (EPIPE) logo após o `write` e que fecha com código 1 → a promessa resolve `{ ok: false, erro/sugestao em pt-BR }` sem exceção não capturada. Rode (falha — a seam `spawnar` não existe), exporte a seam injetável (default: `spawn` real) e registre `filho.stdin.on('error', ...)` que apenas ignora (o `close` já resolve o resultado). Confira suíte + typecheck.

## 4. Catch preciso no garantir_path_comfyui (D-4)
- [x] 4.1 Teste direto do helper puro exportado `eh_erro_sem_pth(erro: unknown): boolean` em `testes/instalar_ferramentas.test.ts`: mensagem começando com `Nenhum pythonXX._pth` → `true`; `new Error('EACCES: permission denied')` e `null` → `false`. Rode (falha — função não existe), implemente o helper em `backend/modulos/instalar_ferramentas.ts` e troque o `catch {}` vazio do `garantir_path_comfyui_real` por `catch (erro) { if (!eh_erro_sem_pth(erro)) throw erro }`. O teste existente de omissão sem `_pth` (lista de destinos sem Python) continua passando. Confira suíte + typecheck.
