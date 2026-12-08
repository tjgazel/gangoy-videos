## Why

A instalação real de ffmpeg/Python/ComfyUI (change `instalar-ferramentas`) é uma caixa preta: o card só mostra a mensagem estática "Instalando…", e o download do torch com vários GB leva 20 a 40 minutos. O usuário não tem como saber se a instalação anda, quanto falta ou se travou (reclamação confirmada durante a verificação na tela da T-4).

## What Changes

- O download vira **streaming por chunks** (`fetch` + `resposta.body` + `fs.createWriteStream`), reportando bytes baixados / total — em vez de `arrayBuffer()` carregando o zip inteiro na memória.
- As funções do instalador reportam **fases**: `baixando` (com %), `extraindo` e `pip` — estas duas **indeterminadas** (sem % inventado: o pip sem tty não emite barra confiável).
- O progresso sai pelo SSE já existente (C-9) como evento `ferramenta_instalando` — **sem rota nova e sem polling**; o POST de instalar continua longo, respondendo só no fim.
- A tela Ferramentas exibe `v-progress-linear` no card: determinada com contador de MB durante o download, indeterminada na extração e no pip, com rótulo da fase em pt-BR.

## Capabilities

### Modified Capabilities
- `ferramentas-ollama`: o painel ganha progresso da instalação ao vivo no card da ferramenta.

## Impact

`backend/modulos/instalar_ferramentas.ts` (download em stream + fases), `backend/modulos/ferramentas.ts` + `backend/servidor.ts` (emissor SSE), `testes/instalar_ferramentas.test.ts` + `testes/ferramentas.test.ts`, `frontend/src/telas/ferramentas.vue` (barra + SSE).

Fora do escopo: percentual dentro da fase de pip (indeterminada de propósito); remoção destrutiva de ferramenta já instalada só para re-verificar a barra na tela (a reinstalação do ffmpeg re-baixa o zip sobre a instalação existente, o que é idempotente).
