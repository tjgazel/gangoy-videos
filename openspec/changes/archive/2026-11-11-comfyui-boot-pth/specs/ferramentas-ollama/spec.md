# Spec Delta

## MODIFIED Requirements

### Requirement: Painel de ferramentas idempotente
O painel Ferramentas SHALL listar ffmpeg, Ollama, Python embutido, ComfyUI e Kokoro-TTS, cada um com chip de status. O ffmpeg, o Python embutido, o ComfyUI e o Kokoro-TTS SHALL ter botão "Instalar" que baixa e instala a ferramenta em `ferramentas/` (D-4/D-8), de forma idempotente. O Ollama SHALL ter apenas botão "Verificar" e nunca ser instalado pelo app (D-6). Uma falha de instalação ou de rede SHALL exibir mensagem em pt-BR. A instalação do ComfyUI SHALL deixar o repo importável pelo Python embutido: o caminho do repo em `ferramentas/comfyui/` entra no `pythonXX._pth` do Python embutido, para que o `main.py` encontre o pacote `comfy` (o build embeddable resolve o `sys.path` só pelo `_pth`, relativo à pasta do Python, e bloqueia `PYTHONPATH`).

#### Scenario: Status e ações por ferramenta (C-5, teste automatizado e verificação na tela)
- **WHEN** o usuário abre a tela Ferramentas e aciona verificar/instalar mais de uma vez
- **THEN** cada item mostra seu status, a ação é idempotente, ffmpeg/Python/ComfyUI/Kokoro instalam de verdade em `ferramentas/` e o Ollama só é verificado; uma falha mostra mensagem em pt-BR

#### Scenario: Instalar ffmpeg e Python embutido (teste automatizado)
- **WHEN** o usuário aciona "Instalar" no ffmpeg ou no Python embutido com a ferramenta ausente em `ferramentas/`
- **THEN** o app baixa e extrai (ffmpeg em `ferramentas/ffmpeg/bin/ffmpeg.exe`; Python em `ferramentas/python/python.exe` com pip habilitado) e o chip fica `ok`; repetir a ação com a ferramenta presente é um no-op que devolve `ok`

#### Scenario: Instalar o ComfyUI (teste automatizado)
- **WHEN** o usuário aciona "Instalar" no ComfyUI ausente
- **THEN** o app baixa o repo para `ferramentas/comfyui/`, instala as dependências no Python embutido E garante que o caminho do repo está no `pythonXX._pth` do Python embutido; a verificação de presença passa a responder; a ação é idempotente se o repo já está presente (sem duplicar a entrada no `_pth`)

#### Scenario: Repo importável no Python embutido (teste automatizado)
- **WHEN** a instalação do ComfyUI conclui e o Python embutido roda `main.py` a partir de `ferramentas/comfyui/`
- **THEN** o `import comfy` resolve (o repo está no `sys.path` via `_pth`), sem depender de `PYTHONPATH` nem do cwd

#### Scenario: Instalação sem Python embutido (teste automatizado)
- **WHEN** o usuário aciona "Instalar" no ComfyUI e o Python embutido ainda não foi instalado
- **THEN** a garantia do `_pth` é omitida sem falhar a instalação; o passo de pip já devolve a mensagem em pt-BR sobre instalar o Python antes

#### Scenario: Ollama só verifica, nunca instala (C-5, teste automatizado e verificação na tela)
- **WHEN** o painel é renderizado ou o backend recebe `instalar` para o Ollama
- **THEN** o Ollama mostra apenas "Verificar" (sem "Instalar") e a ação `instalar` devolve o estado de verificação com a mensagem D-6, sem baixar nada

#### Scenario: Falha de download em pt-BR (teste automatizado)
- **WHEN** a instalação de uma ferramenta falha no download ou na extração (URL indisponível, rede fora)
- **THEN** o chip fica `falha` e a mensagem explica o problema em pt-BR, sem quebrar o app
