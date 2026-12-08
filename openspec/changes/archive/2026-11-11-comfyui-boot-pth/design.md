# Design — comfyui-boot-pth

## D-1 · O `_pth` é a única fonte do `sys.path` do embeddable
**Contexto:** o build embeddable do Python usa `pythonXX._pth` como fonte única do `sys.path`. As entradas resolvem relativas à pasta do próprio Python (`ferramentas/python`), não ao cwd; e a presença do arquivo desativa a variável `PYTHONPATH`. Confirmado na máquina: `PYTHONPATH` setado no ambiente, mas ausente do `sys.path`. Por isso `.` = `ferramentas/python` (não o repo) e o `main.py` não acha o pacote `comfy` mesmo com cwd em `ferramentas/comfyui/`.
**Decisão:** a correção vai no instalador, não no ambiente — `instalar_comfyui` acrescenta ao `_pth` o caminho do repo relativo à pasta do Python (`path.relative(python_dir, comfyui_dir)`, que no Windows vira `..\comfyui`). O patch manual (`..\comfyui`) já provou a abordagem: com a linha, `import comfy` resolve e o ComfyUI sobe em CUDA.
**Alternativa descartada:** exportar `PYTHONPATH` no spawn do ComfyUI — o `_pth` bloqueia a variável (testado: não entra no `sys.path`), então não resolveria.

## D-2 · Edição idempotente como função pura exportada
**Decisão:** `editar_pth(diretorio_python, caminho_relativo)` localiza o `pythonXX._pth` e, se não houver linha idêntica ao caminho relativo (comparação por linha já normalizada), acrescenta-a; se já houver, não reescreve (idempotente — repetir "Instalar" não duplica). Sem `_pth` → `Error` em pt-BR. Exportada para teste direto contra um arquivo real em diretório temporário (padrão do módulo: `localizar_uv`, `comando_instalador`).
**Alternativa descartada:** editar o `_pth` dentro de `habilitar_pip_real` — a instalação do Python não conhece o repo do ComfyUI; acoplar as duas quebra a separação idempotente de cada instalação.

## D-3 · Chamada injetada como novo método de `DepsInstalarFerramentas`
**Decisão:** `DepsInstalarFerramentas` ganha `garantir_path_comfyui(destino_comfyui)`. A implementação real deriva a pasta do Python (irmã `python/` do destino `comfyui/`), calcula `path.relative` e chama `editar_pth`; se a pasta do Python (ou o `_pth`) não existir, OMITE a edição sem falhar — o passo de pip seguinte já devolve a mensagem pt-BR existente ("instale o Python antes do ComfyUI"). `instalar_comfyui` chama o método logo após o `desaninhar`, antes do pip. Os testes usam o fake que registra a chamada.
**Alternativa descartada:** `instalar_comfyui` chamando `editar_pth` direto (sem injetar) — os cinco testes existentes do ComfyUI não instalam o Python antes, começariam a falhar com "sem `_pth`" e exigiriam reescrever o setup de cada um, sem ganho de legibilidade.

## D-4 · Omitir (não falhar) quando o Python não foi instalado
**Decisão:** a garantia do `_pth` é best-effort: sem Python embutido, a instalação do ComfyUI segue (e o pip falha com a mensagem já existente em pt-BR). A ordem do painel já é Python → ComfyUI, então o caso "sem Python" é anômalo e a falha relevante é a do pip, não a do `_pth`.
**Alternativa descartada:** falhar cedo no `_pth` com mensagem dedicada — duplicaria a mesma orientação do pip e quebraria a instalação em sequência válida.
