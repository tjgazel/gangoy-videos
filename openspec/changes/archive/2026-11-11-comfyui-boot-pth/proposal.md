# Change: instalar_comfyui garante o repo no _pth do Python embutido

## Why
O build embeddable do Python usa `pythonXX._pth` como fonte ÚNICA do `sys.path`: as entradas resolvem relativas à pasta do próprio Python (não ao cwd) e a presença do arquivo bloqueia a variável `PYTHONPATH`. Por isso o repo do ComfyUI (`ferramentas/comfyui/`) nunca entra no `sys.path` do interpretador embutido: o `main.py` falha em `import comfy` (`ModuleNotFoundError: No module named 'comfy'`) e o auto-início (change `auto-abrir-comfyui`) sempre termina em `timeout`. Uma instalação limpa (`instalar_python`) regenera o `_pth` sem o repo e o bug volta — o que funciona hoje é um patch manual no arquivo.

## What changes
- `instalar_comfyui` (`backend/modulos/instalar_ferramentas.ts`), ao finalizar a extração + normalização do repo, passa a GARANTIR que o caminho do repo está no `pythonXX._pth` do Python embutido (caminho relativo à pasta do Python, ex.: `..\comfyui` no Windows). Idempotente: com a entrada já presente, não reescreve.
- A edição central vira função pura exportada (`editar_pth(diretorio_python, caminho_relativo)`), testável direto contra um arquivo `_pth` real em diretório temporário (padrão do módulo: `localizar_uv`, `comando_instalador`).
- A chamada entra injetada como novo método de `DepsInstalarFerramentas` (`garantir_path_comfyui(destino)`), com implementação real que localiza o Python irmão e omite a edição quando o Python não foi instalado (o pip seguinte já falha com a mensagem pt-BR existente).
- Spec `ferramentas-ollama` MODIFIED: cenário "Instalar o ComfyUI" passa a incluir o repo importável no Python embutido.

## Fora de escopo
- Alterar o fluxo de auto-início (`auto-abrir-comfyui`) — nem o spawn nem os probes mudam.
- Matar/reiniciar processo do ComfyUI.
- Suporte a SO não-Windows (o embeddable usado é amd64 Windows; a mesma lógica via `path.relative` já cobre POSIX se vier).

## Impact
- Specs: `ferramentas-ollama` (MODIFIED).
- Código: `backend/modulos/instalar_ferramentas.ts` (função `editar_pth` exportada; método `garantir_path_comfyui` na interface + implementação real em `deps_reais`; chamada em `instalar_comfyui`).
- Testes: `testes/instalar_ferramentas.test.ts` (estender: `editar_pth` direto + wiring na instalação do ComfyUI).
