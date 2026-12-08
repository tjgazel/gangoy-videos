## Why

O botão "Instalar" do painel Ferramentas hoje só relê o estado e devolve uma orientação em pt-BR ("coloque o binário em ferramentas/ffmpeg/", "baixe o build embeddable"). É o passo "baixar" da D-8 ("detectar → baixar/verificar → reportar") que nunca foi implementado: o usuário clica em "Instalar" esperando que o app baixe e instale a ferramenta em `ferramentas/` — e isso não acontece (só o Kokoro é instalado de verdade).

## What Changes

- `Instalar` vira uma instalação real, idempotente (D-8), para **ffmpeg** (build do gyan), **Python embutido** (build embeddable do python.org + pip habilitado) e **ComfyUI** (repo + dependências no Python embutido).
- **Ollama** perde o botão "Instalar" e fica só com "Verificar" — é a única ferramenta que o app nunca instala (D-6); a ação `instalar` do Ollama vira no-op de verificação no backend.
- Sem dependência de pacote nova: download por `fetch` (padrão do Kokoro) e extração de zip pelo `tar` nativo do Windows.
- Falha de download/extração/rede exibe mensagem em pt-BR com estado `falha`.

## Capabilities

### Modified Capabilities
- `ferramentas-ollama`: o requisito "Painel de ferramentas idempotente" ganha as ações de instalar de verdade (ffmpeg, Python, ComfyUI) e o Ollama passa a ter só "Verificar".

## Impact

Novo módulo `backend/modulos/instalar_ferramentas.ts` (funções puras; download/extração/pip injetáveis, fakes nos testes) + testes; ajustes em `backend/modulos/ferramentas.ts`, `backend/servidor.ts`, `testes/ferramentas.test.ts` e `frontend/src/telas/ferramentas.vue` (oculta o "Instalar" do Ollama).

Fora do escopo: os **pesos dos modelos** (SDXL/LTX-Video) — baixados na primeira renderização (F2/F4); o app continua **não iniciando** o ComfyUI automaticamente (início manual na porta 8188); empacotamento macOS/Linux (F6).
