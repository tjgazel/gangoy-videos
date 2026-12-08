## Context

O passo "baixar" da D-8 ("detectar → baixar/verificar → reportar") nunca foi implementado: `instalar_ferramenta` (`backend/modulos/ferramentas.ts`) só relê o estado e devolve orientação em pt-BR. Este change implementa o download real para ffmpeg, Python embutido e ComfyUI, replicando o padrão do Kokoro (`backend/modulos/instalar_kokoro.ts`: `fetch` + `writeFile`, pip via `spawn`, `deps_reais`).

## Decisões técnicas

- **D-10 (fontes de download):** ffmpeg = build essentials/full do gyan.dev; Python embutido = `python-3.x-embed-amd64.zip` do python.org; ComfyUI = zip do repo `comfyanonymous/ComfyUI` (sem depender do git). URLs ficam num único lugar no módulo, ajustáveis.
- **D-11 (extração sem dependência nova):** zip é extraído pelo `tar -xf` nativo do Windows (`spawn('tar', ['-xf', z, '-C', destino])`). O layout do gyan extrai numa subpasta versionada → o instalador normaliza movendo o `bin/` para `ferramentas/ffmpeg/bin/` (candidato já aceito pelo probe `probes_reais`).
- **D-12 (pip no Python embutido):** o build embeddable não traz `ensurepip`/pip → o instalador baixa `get-pip.py` e roda `python.exe get-pip.py`, habilitando `import site` no `pythonXX._pth`. Kokoro/TTS/ComfyUI instalam os pacotes nesse mesmo prefixo (D-4).
- **D-13 (ComfyUI só repo + deps):** "instalar o ComfyUI" = baixar o repo + `pip install -r requirements.txt` no Python embutido; os pesos dos modelos (SDXL/LTX) seguem baixados na primeira renderização (F2/F4). O app continua sem iniciar o ComfyUI (início manual na porta 8188).
- **D-14 (Ollama só verifica):** o frontend oculta o botão "Instalar" do Ollama; a ação `instalar` do backend para o Ollama vira no-op que relê o estado (sem download), com a mensagem D-6.

## Alternativas descartadas

- **winget/choco:** D-8 manda as ferramentas dentro do app (`ferramentas/`), sem instalador de sistema.
- **Dependência nova de unzip (ex.: `adm-zip`):** o `tar` nativo do Windows já extrai zip; evitamos dependência nova.
- **Python próprio para o ComfyUI:** manter o prefixo embutido único (D-4) evita um segundo interpretador; se houver conflito de versões (torch × Kokoro) na verificação, o fallback é um prefixo dedicado em `ferramentas/comfyui/` (rastrear no apply).

## Risks / Trade-offs

- **torch × embeddable-python:** o build embeddado + as versões pinadas do `requirements.txt` do ComfyUI podem exigir ajuste de `_pth`/flags de wheel; confirmar na primeira tarefa de apply num diretório temporário, não na suíte de 220 testes (que usa fakes).
- **Download grande do torch (vários GB):** lento em rede instável; a falha é reportada em pt-BR (cenário de rede).
- **Drift de URL/versão** do gyan e do python.org: testar extração com um zip fake, não com a rede real; as URLs são um único ponto de ajuste.
