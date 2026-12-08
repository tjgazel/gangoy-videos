# Design

## D-1 · Conectar a saída do LoraLoader
**Decisão:** quando `params.lora` está presente, os consumidores são re-wireados para o `LoraLoader` — text2img: `8.inputs.model → ['11',0]` e `6.inputs.clip`/`7.inputs.clip → ['11',1]`; img2vid: `28.inputs.model → ['27',0]` e `26.inputs.clip → ['27',1]`. No img2vid, cria o nó `29` (CLIPTextEncode negativo, mesmo texto vazio do nó 7 do text2img) com `clip` vindo do LoraLoader (ou do checkpoint 20 sem lora), e `28.inputs.negative → ['29',0]` — hoje aponta para o próprio nó positivo 26. Sem lora, a estrutura fica idêntica à atual (nós 11/27 ausentes, consumidores no checkpoint).
**Alternativa descartada:** criar o LoraLoader sempre (mesmo sem nome) — muda o workflow enviado ao ComfyUI nos casos sem estilo e quebra a estrutura esperada pelos testes existentes.

## D-2 · Shutdown com C-10 em produção
**Decisão:** `parar()` chama `ao_fechar_aplicacao(banco)` antes de `banco.close()` (o hook precisa do banco aberto para o UPDATE e para `anunciar`). O bloco CLI registra `SIGINT` e `SIGTERM` chamando `inst.parar()` e `process.exit(0)` — o handler é reentrante (segundo sinal sai à força). Teste: servidor em porta efêmera + job criado `executando` → `parar()` → job `interrompido` (mesmo padrão dos testes que hoje chamam `ao_fechar_aplicacao` direto).
**Alternativa descartada:** só registrar o signal handler sem tocar no `parar()` — o hook seguiria morto quando `parar()` for chamado por qualquer outro caminho (testes, future Electron quit).

## D-3 · EPIPE no stdin do TTS
**Decisão:** `chamar_python` ganha seam `spawnar` injetável (default: `spawn` real do `node:child_process`) e registra `filho.stdin.on('error', ...)` que apenas ignora — o handler de `close` já resolve `{ok:false}` com erro/sugestão em pt-BR (código ≠ 0). O teste injeta um filho fake cujo `stdin` emite `error` logo após o `write` e que fecha com código 1: a promessa resolve limpa, sem exceção não capturada.
**Alternativa descartada:** tratar o EPIPE como erro de síntese à parte — o `close` com código ≠ 0 já cobre o diagnóstico; separar criaria dois caminhos para o mesmo resultado.

## D-4 · Catch preciso no garantir_path_comfyui
**Decisão:** helper puro exportado `eh_erro_sem_pth(erro: unknown): boolean` — verdadeiro só para `Error` cuja mensagem comece com `Nenhum pythonXX._pth` (a única condição em que o spec manda omitir a edição). O catch vira `catch (erro) { if (!eh_erro_sem_pth(erro)) throw erro }`. Teste direto do helper (mensagem exata → true; `Error('EACCES...')` → false) + o teste existente de omissão sem `_pth` continua passando.
**Alternativa descartada:** criar uma classe de erro específica no `editar_pth` — exigiriria mudar a assinatura/mensagem já testada da função pública por um caso que o prefixo da mensagem resolve.
