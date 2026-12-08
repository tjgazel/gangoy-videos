# Proposal

## Why

A API local aceita qualquer origem (`Access-Control-Allow-Origin: *`), então qualquer site aberto
no navegador pode instalar ferramentas, apagar projetos ou trocar o workspace (diagnóstico,
item 5). Além disso, o app empacotado não sobe a API (item 8), as migrations rodam sem transação
e com `foreign_keys` desligado, deixando o `ON DELETE CASCADE` inerte (item 9), e portas, URLs e
caminhos de `ferramentas/` e do Python estão espalhados com `process.cwd()` (item 7). Sem isso
não dá para gerar um instalador que funcione fora do repositório.

## What Changes

- **BREAKING (API):** toda rota exige um token de sessão gerado a cada execução; origens fora da
  lista (app empacotado e dev server) recebem 403 e o CORS deixa de ser `*`.
- O cliente (`api.ts`) envia o token em header; a stream de eventos e as URLs de mídia levam o
  token na query (só nessas rotas GET).
- O preload expõe o token ao renderer; em dev um script gera o token e o entrega à API, ao
  Electron e ao dev server.
- No app empacotado, o Electron sobe a API num `utilityProcess`, carrega o renderer por um
  protocolo próprio (`app://gangoy`) e, ao fechar, encerra a API e o ComfyUI que ela lançou.
- Migrations rodam cada uma numa transação; depois delas o banco remove órfãos de tabelas com
  cascade e liga `PRAGMA foreign_keys = ON`.
- Módulo `Config` único (portas, URLs, raiz do app, `ferramentas/`, Python, migrations, workspace
  padrão, token, origens), lido do ambiente com padrões de dev e injetável no servidor.
- Instalador NSIS por usuário (electron-builder), sem UAC, com `ferramentas/` dentro da pasta de
  instalação e preservada nas atualizações.

## Capabilities

### New Capabilities
- `seguranca-local`: token de sessão e restrição de origem na API local.
- `config-central`: configuração única de portas, URLs e caminhos do backend.
- `banco-migracoes`: migrations transacionais e chaves estrangeiras ativas.
- `api-no-electron`: ciclo de vida da API dentro do app empacotado.
- `instalador-windows`: instalação por usuário e local das ferramentas no app instalado.

### Modified Capabilities
- `servidor-api`: `DepsServidor` passa a receber `config` e `seguranca`.
- `cliente-api`: o cliente envia o token de sessão em toda chamada.
- `auto-abrir-comfyui`: o ComfyUI lançado pela API é encerrado junto com ela.

## Impact

- Backend: `servidor.ts`, `banco.ts`, `caminhos.ts`, novo `config.ts` e `seguranca.ts`, módulos
  de ferramentas, TTS, Ollama e ComfyUI; entrada nova para o `utilityProcess`.
- Electron: `app/main/index.ts`, `abrir_pasta.ts`, preload, protocolo `app://`.
- Frontend: `config.ts`, `api.ts`, `stores/fila.ts`, `ponte_gangoy.d.ts`.
- Build: `electron.vite.config.ts`, `package.json` (scripts `dev` e `dist`), nova dependência de
  dev `electron-builder`, `electron-builder.yml` e `build/installer.nsh`.

## Fora do escopo

- Mover o workspace e o bootstrap em `%APPDATA%` (change `migrar-workspace`).
- Auto-update, assinatura de código e instalador para outras plataformas.
- Encerrar o Ollama (é do usuário e compartilhado com outras ferramentas).
- Separar `servidor.ts` em módulos e o SSE fora do singleton (outras changes do roadmap).
