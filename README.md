# Gangoy Vídeos

[![Licença: AGPL-3.0-or-later](https://img.shields.io/badge/licen%C3%A7a-AGPL--3.0--or--later-blue.svg)](LICENSE)

Aplicativo desktop local para produzir vídeos narrativos em português do Brasil, pensado para canais *faceless* (mistério, folclore, história sombria e ficção dark). O planejamento, o roteiro, a narração, as imagens, a montagem e o export rodam na sua máquina; a nuvem é opcional.

O app é feito com **Electron + Vue 3 + Vuetify** na interface, **Express + SQLite (`node:sqlite`)** no servidor local e **Ollama** para o texto. Não há envio automático para o YouTube nesta versão: a publicação fica fora do escopo atual.

## O que já funciona

- Projetos com plano, enredo e episódios, com aprovação entre episódios.
- Personagens com voz própria, narrador fixo e continuidade de voz por cena.
- Narração local com **Kokoro-TTS** (padrão, inclusive `kokoro/pf_dora`) e, opcionalmente, vozes do **ElevenLabs** com catálogo unificado, prévia, teste cego e controle de consumo.
- Imagens por cena no **ComfyUI** (SDXL, checkpoints e LoRAs) com prompts em português e inglês.
- Vídeo com **Ken Burns** ou movimento por IA (LTX/Wan), montagem, legendas, edição por cena e export.
- Fila de jobs com progresso, cancelamento e retomada, sem travar a interface.
- Testes automatizados e verificação de tipos no próprio repositório.

## Requisitos

- **Windows** para o aplicativo empacotado (o desenvolvimento também roda no Linux).
- **Node.js 22.13 ou mais novo** — o banco usa `node:sqlite` sem opção extra a partir dessa versão.
- **Ollama** em execução, com pelo menos um modelo de texto instalado. O modelo é escolhido nas configurações do projeto.
- **ffmpeg** para montagem, legendas e normalização de áudio de nuvem.
- **ComfyUI** com um checkpoint SDXL para gerar imagens (opcional se você não for gerar imagens).
- **Kokoro-TTS** para a voz local (instalável pelo painel de ferramentas do app); **ElevenLabs** é opcional.
- Placa de vídeo com memória suficiente para o modelo e para o ComfyUI. Sem GPU funciona, mas fica bem mais lento.

## Instalação e uso

```bash
git clone git@github.com:tjgazel/gangoy-videos.git
cd gangoy-videos
npm install
npm run dev
```

Na primeira execução, escolha a pasta do workspace: nela ficam o banco SQLite, os projetos e toda a mídia gerada. Para backup ou para levar a outro computador, basta copiar essa pasta.

Para gerar o instalador do Windows:

```bash
npm run dist
```

## Configuração

- **Na interface:** workspace, modelos do Ollama, visual, vozes, ferramentas (Kokoro, ComfyUI, ffmpeg) e demais ajustes do projeto.
- **Voz na nuvem (opcional):** defina `ELEVENLABS_API_KEY` no ambiente antes de abrir o app. A chave não é gravada no banco nem devolvida pela API; sem ela, o app segue funcionando só com o Kokoro.
- **Cota e custo do ElevenLabs:** `ELEVENLABS_COTA_CREDITOS` (padrão `10000`), `ELEVENLABS_PRECO_CREDITO_USD` (padrão `0`) e `ELEVENLABS_CAMBIO_BRL` (padrão `1`). O cartão de custo usa esses valores para mostrar créditos, reais e o alerta em 80% da cota.
- **Variáveis do app:** as principais começam com `GANGOY_` (por exemplo, `GANGOY_WORKSPACE_PADRAO` e `GANGOY_DIR_DADOS`); os padrões ficam em `backend/nucleo/config.ts`.

A chave do ElevenLabs nunca deve ser colocada no frontend, em log, em mensagem de erro ou no banco.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Sobe a API e o Electron com recarga automática |
| `npm run dev:api` | Sobe só a API local |
| `npm run dev:ui` | Sobe só a interface com Electron + Vite |
| `npm run build` | Compila o app com `electron-vite` |
| `npm run dist` | Compila e gera o instalador NSIS do Windows |
| `npm test` | Roda a suíte com Vitest (sem Ollama, ComfyUI ou rede) |
| `npm run typecheck` | Verifica os tipos do backend e da interface |

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `backend/` | Servidor Express, uma pasta por funcionalidade (`canais/`, `roteiro/`, `voz/`, `midia/`…) e `nucleo/` com servidor, banco, config e segurança |
| `electron/` | App desktop: `main/`, `preload/`, `api/` (entrada da API), `scripts/` de desenvolvimento e `instalador/` |
| `frontend/` | Interface Vue 3 + Vuetify (telas, componentes e API do cliente) |
| `compartilhado/` | Contratos Zod usados pelo backend e pelo frontend |
| `banco/migrations/` | Migrações SQL do SQLite |
| `testes/` | Testes (`backend/` espelha as pastas do servidor, `electron/`, `e2e/`) e da interface |
| `openspec/` | Especificações e changes no fluxo OpenSpec do projeto |

O código, os nomes de arquivos e os identificadores seguem o português, sem acento nos identificadores.

## Licença

[GNU Affero General Public License v3.0 ou posterior](LICENSE) (AGPL-3.0-or-later).

Você pode usar, estudar, modificar e redistribuir o Gangoy Vídeos, inclusive para fins comerciais. Quem distribuir uma versão modificada, ou oferecê-la a outras pessoas pela rede, precisa disponibilizar o código-fonte dela sob a mesma licença. Contribuições enviadas a este repositório entram sob a mesma licença.
