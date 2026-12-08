# Tasks

Decisões: `design.md` (D1 a D13). Onde o trecho a ler é longo, a tarefa dá uma âncora de `grep`
em vez de linhas.

> **Execução com modelo local.** O campo `Modelo` indica a dificuldade: `haiku` = simples,
> `sonnet` = média, `opus` = complexa. Com um único modelo local, execute na ordem, uma tarefa
> por vez. Tarefas marcadas **[MANUAL]** param o agente: ele avisa o usuário, mostra o roteiro
> e só segue quando o usuário confirmar o resultado. Nunca rode `ollama stop`. Download de
> pacote só na tarefa 6.1.

## 1. Config central

- [x] 1.1 Criar `backend/config.ts` com `carregar_config` e `config_padrao`
  - Modelo: haiku
  - Cobre: config-central — Configuração única do backend (Padrões de dev; App instalado; Origens do ambiente)
  - Ler antes: `backend/caminhos.ts`, design.md D8
  - Arquivos: `backend/config.ts` (novo), `testes/config.test.ts` (novo)
  - Teste primeiro: os 3 cenários com `carregar_config(env, cwd)` puro (use `path.win32` nas asserções só se o teste rodar em Windows; senão compare com `path.join`); `config_padrao()` devolve o mesmo objeto em duas chamadas
  - Feito quando: `npx vitest run testes/config.test.ts` verde

- [x] 1.2 Usar o `Config` em `caminhos.ts`, `banco.ts` e no boot do `servidor.ts`
  - Modelo: sonnet
  - Cobre: config-central — Configuração única do backend
  - Ler antes: `backend/caminhos.ts`, `backend/banco.ts:20-45`, `backend/servidor.ts` (grep `process.cwd()` e `8188`), design.md D8
  - Arquivos: `backend/caminhos.ts`, `backend/banco.ts`, `backend/servidor.ts`, `testes/config_literais.test.ts` (novo)
  - Contexto: `aplicar_migracoes` passa a usar `config_padrao().dir_migrations` (sem `import.meta.url`); `probes_auto_ligar_reais` usa `caminho_python` e `dir_comfyui`; o log de ComfyUI ativo usa `url_comfyui`. `DepsServidor` ganha `config?: Partial<Config>` mesclado ao padrão.
  - Teste primeiro: `config_literais.test.ts` varre uma lista de arquivos "migrados" (por ora os 3 desta tarefa) procurando `process.cwd()`, `8188`, `11434` e `python.exe` fora de comentários → nenhuma ocorrência
  - Feito quando: o teste novo e `npm test` verdes

- [x] 1.3 Migrar `ferramentas.ts`, `instalar_kokoro.ts` e `servico_tts.ts`
  - Modelo: haiku
  - Cobre: config-central — Nenhum caminho ou porta fora da configuração
  - Ler antes: `grep -n "process.cwd()\|python.exe\|8188\|11434" backend/modulos/ferramentas.ts backend/modulos/instalar_kokoro.ts backend/modulos/servico_tts.ts`
  - Arquivos: os 3 módulos, `testes/config_literais.test.ts`
  - Teste primeiro: acrescentar os 3 arquivos à lista do teste de literais (fica vermelho)
  - Feito quando: teste de literais e `npm test` verdes

- [x] 1.4 Migrar `catalogo_modelos.ts`, `instalar_ferramentas.ts` e `permissoes.ts`
  - Modelo: haiku
  - Cobre: config-central — Nenhum caminho ou porta fora da configuração
  - Ler antes: `grep -n "process.cwd()\|python.exe\|8188\|11434"` nos 3 arquivos
  - Arquivos: os 3 módulos, `testes/config_literais.test.ts`
  - Contexto: os parâmetros `raiz`/`pasta_app` continuam; só o padrão passa a ser `config_padrao().raiz_app`.
  - Teste primeiro: acrescentar os 3 arquivos à lista do teste de literais
  - Feito quando: teste de literais e `npm test` verdes

- [x] 1.5 Migrar `versoes_ferramentas.ts`, `job_render_imagem.ts` e `servico_comfyui.ts`
  - Modelo: haiku
  - Cobre: config-central — Nenhum caminho ou porta fora da configuração
  - Ler antes: `grep -n "process.cwd()\|python.exe\|8188\|11434"` nos 3 arquivos
  - Arquivos: os 3 módulos, `testes/config_literais.test.ts`
  - Teste primeiro: acrescentar os 3 arquivos à lista do teste de literais
  - Feito quando: teste de literais e `npm test` verdes

- [x] 1.6 Migrar `servico_ollama.ts` e `rotas/modelos.ts` e varrer todo o `backend/`
  - Modelo: haiku
  - Cobre: config-central — Nenhum caminho ou porta fora da configuração (Varredura do backend)
  - Ler antes: `grep -rn "process.cwd()\|python.exe\|8188\|11434" backend --include=*.ts | grep -v "backend/config.ts"`
  - Arquivos: `backend/modulos/servico_ollama.ts`, `backend/rotas/modelos.ts`, `testes/config_literais.test.ts` (se a varredura achar outro arquivo, inclua-o até o limite de 5)
  - Teste primeiro: o teste de literais troca a lista pela varredura de todo `backend/**/*.ts` exceto `config.ts`
  - Feito quando: teste de literais e `npm test` verdes

## 2. Banco: transação e FK

- [x] 2.1 Cada migration numa transação
  - Modelo: sonnet
  - Cobre: banco-migracoes — Migration em transação (Falha no meio; Reabrir depois de corrigir)
  - Ler antes: `backend/banco.ts`, design.md D11
  - Arquivos: `backend/banco.ts`, `testes/banco_migracoes.test.ts` (novo)
  - Contexto: `aplicar_migracoes` aceita o diretório por parâmetro (padrão do `Config`) para o teste usar uma pasta temporária em `testes/.tmp/`.
  - Teste primeiro: os 2 cenários com uma pasta de migrations temporária
  - Feito quando: teste novo e `npm test` verdes

- [x] 2.2 Limpar órfãos e ligar `foreign_keys`
  - Modelo: sonnet
  - Cobre: banco-migracoes — Chaves estrangeiras ativas (Cascade funciona; Órfãos antigos limpos; Filho sem pai recusado)
  - Ler antes: `backend/banco.ts`, `banco/migrations/004_personagens.sql`, `banco/migrations/005_cenas.sql`, design.md D11
  - Arquivos: `backend/banco.ts`, `testes/banco_fk.test.ts` (novo), até 3 testes existentes que inserirem filhos sem projeto
  - Contexto: use `PRAGMA foreign_key_list(<tabela>)` para saber se a FK tem `on_delete = 'CASCADE'`. Para criar o órfão no teste, desligue `foreign_keys` na conexão de preparo.
  - Teste primeiro: os 3 cenários
  - Feito quando: teste novo e `npm test` verdes; se mais de 3 testes antigos quebrarem, pare e proponha dividir

## 3. Segurança da API

- [x] 3.1 Middleware de token e origem
  - Modelo: sonnet
  - Cobre: seguranca-local — Token de sessão obrigatório; Token na query só para eventos e mídia; Origem restrita (cenários automatizados)
  - Ler antes: `backend/servidor.ts` (grep `cors_local`), formato de erro (grep `tratar_erro` em `backend/`), design.md D1 a D3
  - Arquivos: `backend/seguranca.ts` (novo), `testes/seguranca.test.ts` (novo)
  - Teste primeiro: app Express mínimo na porta 0 com o middleware e rotas falsas (`/api/projetos`, `/api/eventos`, `/api/midia/x/a.png`, `POST /api/ferramentas/ffmpeg/instalar`), cobrindo todos os cenários automatizados das três exigências
  - Feito quando: teste novo verde

- [x] 3.2 Ligar a segurança no servidor e no boot real
  - Modelo: sonnet
  - Cobre: servidor-api — Composição do servidor por DepsServidor (Segurança injetada); seguranca-local — Boot real sempre com token
  - Ler antes: `backend/servidor.ts` (grep `cors_local`, `export function iniciar_servidor`), `backend/seguranca.ts`, design.md D6 e D7
  - Arquivos: `backend/servidor.ts`, `testes/seguranca_servidor.test.ts` (novo)
  - Contexto: remover `cors_local`; sem `seguranca`, nenhum header CORS (testes existentes não mandam `Origin`). `iniciar_servidor` usa `config.token` ou gera 32 bytes e imprime `[api] Token de sessão (dev): <token>` só quando gerado.
  - Teste primeiro: cenário "Segurança injetada"; `iniciar_servidor({ porta: 0, caminho_banco: <tmp>, auto_iniciar_comfyui: false })` sem `GANGOY_TOKEN` → 401 sem token; com `GANGOY_TOKEN` → aceita só ele
  - Feito quando: testes novos e `npm test` verdes

- [x] 3.3 Main do Electron manda o token ao consultar o workspace
  - Modelo: haiku
  - Cobre: seguranca-local — Token de sessão obrigatório (o main também é cliente)
  - Ler antes: `app/main/abrir_pasta.ts`, teste existente (`grep -rln abrir_pasta_validada testes`)
  - Arquivos: `app/main/abrir_pasta.ts`, o teste existente dele
  - Contexto: `DepsAbrirPasta` ganha `token: string`; o `fetch` leva `X-Gangoy-Token`. O `index.ts` passa o token na tarefa 4.3.
  - Teste primeiro: o `fetch` falso recebe o header com o token
  - Feito quando: teste verde

## 4. Token no cliente e no dev

- [x] 4.1 `obter_token` e header no cliente
  - Modelo: haiku
  - Cobre: cliente-api — Token de sessão nas chamadas do cliente (Header em toda chamada; URL de mídia com token); seguranca-local — Token entregue ao renderer (Ponte; Meta tag)
  - Ler antes: `frontend/src/config.ts`, `frontend/src/api.ts:80-100` e `:384-392`, `frontend/src/ponte_gangoy.d.ts`, `testes/cliente_api.test.ts:1-40`, design.md D5
  - Arquivos: `frontend/src/config.ts`, `frontend/src/api.ts`, `frontend/src/ponte_gangoy.d.ts`, `testes/cliente_api.test.ts`
  - Contexto: com token vazio, `url_midia` não acrescenta `t` (os testes de UI que comparam `src` seguem iguais). `request` mescla `X-Gangoy-Token` aos headers recebidos.
  - Teste primeiro: os 2 cenários do cliente-api e os 2 de entrega (ponte e meta)
  - Feito quando: testes verdes, `testes/frontend_sem_fetch_cru.test.ts` verde

- [x] 4.2 Stream de eventos com token
  - Modelo: haiku
  - Cobre: cliente-api — Token de sessão nas chamadas do cliente (Stream de eventos com token)
  - Ler antes: `frontend/src/stores/fila.ts:90-110`, `testes/apoio/event_source_falso.ts`
  - Arquivos: `frontend/src/stores/fila.ts`, `testes/ui/fila_token.test.ts` (novo)
  - Teste primeiro: com token `X`, o `EventSource` falso recebe `<base>/api/eventos?t=X`
  - Feito quando: teste novo e `npm test` verdes

- [x] 4.3 Token no main e no preload
  - Modelo: sonnet
  - Cobre: seguranca-local — Token entregue ao renderer (Ponte do Electron)
  - Ler antes: `app/main/index.ts`, `app/preload/index.ts`, design.md D5
  - Arquivos: `app/main/sessao.ts` (novo), `app/main/index.ts`, `app/preload/index.ts`, `testes/sessao.test.ts` (novo)
  - Contexto: `sessao.ts` exporta `gerar_token()` (32 bytes hex) e `token_da_execucao(env, empacotado)`: em dev usa `GANGOY_TOKEN` (avisa no console se faltar); empacotado gera um novo. `index.ts` registra `ipcMain.on('sessao:token', e => { e.returnValue = token })` e passa o token a `abrir_pasta_validada`. O preload expõe `token: ipcRenderer.sendSync('sessao:token')`.
  - Teste primeiro: `gerar_token` tem 64 hex e muda a cada chamada; `token_da_execucao` nos dois modos
  - Feito quando: teste novo verde e `npm run typecheck` sem erro novo

- [x] 4.4 `npm run dev` gera e distribui o token
  - Modelo: sonnet
  - Cobre: seguranca-local — Token entregue ao renderer (Meta tag em dev; Build sem token); Origem restrita (porta fixa do dev server)
  - Ler antes: `package.json` (scripts), `electron.vite.config.ts`, `scripts/electron-clean.cjs:1-30`, design.md D3 e D6
  - Arquivos: `scripts/token_dev.cjs` (novo), `scripts/dev.cjs` (novo), `package.json`, `electron.vite.config.ts`, `testes/token_dev.test.ts` (novo)
  - Contexto: `token_dev.cjs` exporta `gerar_token()` e `plugin_meta_token(token)` (Vite, `apply: 'serve'`, `transformIndexHtml` injeta a meta). `dev.cjs` gera o token, põe em `process.env.GANGOY_TOKEN` e roda o mesmo comando `concurrently` de hoje (spawn com `shell: true`, `stdio: 'inherit'`). No renderer: `server: { port: 5173, strictPort: true }` e o plugin lendo `process.env.GANGOY_TOKEN`.
  - Teste primeiro: `transformIndexHtml` com token injeta a meta; o plugin tem `apply: 'serve'`; sem token não injeta nada
  - Feito quando: teste novo verde; `npm run dev` sobe API e Electron e o console da API não mostra "Token de sessão (dev)" (veio do ambiente)

- [x] 4.5 [MANUAL] Conferir o dev e o bloqueio de site externo
  - Conferido em 2026-11-20: `npm run dev` (scripts/dev.cjs) com token de 64 hex na meta tag; API sem token 401, com token 200, Origin externa 403 (inclusive com o token certo e no preflight), mídia com `?t=` 200 e sem 401. App no Chrome em localhost:5173 com miniaturas e vídeo carregando com `t=` e SSE conectado (`evidencias/dev_com_token.jpg`).
  - Modelo: usuário
  - Cobre: seguranca-local — Fluxo de dev intacto; Site externo no navegador do usuário
  - Roteiro: 1) em um terminal `powershell`, na raiz do projeto, rode `npm run dev`; 2) no app, abra a lista de projetos e um projeto com imagens: miniaturas e imagens das cenas carregam; 3) dispare um job curto e confira o dock atualizando ao vivo; 4) no Chrome, abra `https://example.com`, F12, console: `fetch('http://127.0.0.1:8787/api/projetos').then(r=>r.status)` → falha de CORS ou 403; 5) em outro terminal: `curl -s -o NUL -w "%{http_code}" http://127.0.0.1:8787/api/projetos` → `401`; 6) salve um print do passo 4 em `openspec/changes/endurecer-app/evidencias/site_externo.png`.
  - O agente: roda `npm test` e `npm run typecheck`, avisa o usuário, mostra o roteiro e para.

## 5. API dentro do Electron

- [x] 5.1 Entrada da API para o `utilityProcess`
  - Modelo: sonnet
  - Cobre: api-no-electron — API iniciada pelo Electron (API pronta; Falha no boot); Encerramento da API (Parada limpa)
  - Ler antes: `backend/servidor.ts` (grep `export function iniciar_servidor` e `rodando_pelo_cli`), design.md D9 e D10
  - Arquivos: `backend/entrada_electron.ts` (novo), `testes/entrada_electron.test.ts` (novo)
  - Contexto: exporta `executar_entrada(porta_pai, iniciar)`, onde `porta_pai` tem `postMessage` e `on('message')` (o real é `process.parentPort`). Envia `{tipo:'pronta'}` ou `{tipo:'erro', mensagem}`; em `{tipo:'parar'}` chama `parar()` e depois `process.exit(0)` (injetável). Só chama `executar_entrada` de verdade quando `process.parentPort` existe.
  - Teste primeiro: porta falsa recebe `pronta`; `iniciar` que rejeita gera `erro` com a mensagem; `parar` chama `parar()` e a saída injetada
  - Feito quando: teste novo verde

- [x] 5.2 Empacotar a entrada da API no build e conferir `node:sqlite`
  - Modelo: sonnet
  - Cobre: api-no-electron — API iniciada pelo Electron no app empacotado
  - Ler antes: `electron.vite.config.ts`, design.md D9 e riscos
  - Arquivos: `electron.vite.config.ts`
  - Contexto: `main.build.lib.entry` vira `{ index: 'app/main/index.ts', api: 'backend/entrada_electron.ts' }`. Antes de seguir, confira: `$env:ELECTRON_RUN_AS_NODE=1; npx electron -e "require('node:sqlite'); console.log(process.versions.node)"`. Se `node:sqlite` falhar, pare e pergunte.
  - Teste primeiro: não se aplica (build); a checagem acima é o teste
  - Feito quando: `npm run build` gera `out/main/index.js` e `out/main/api.js`, e a checagem do `node:sqlite` imprime a versão do Node

- [x] 5.3 Subir e parar a API pelo main
  - Modelo: opus
  - Cobre: api-no-electron — API pronta; Falha no boot; Parada limpa; API travada
  - Ler antes: design.md D9 e D10; Context7 para `utilityProcess.fork` (opções `cwd`, `env`, `stdio`, `serviceName`) se tiver dúvida
  - Arquivos: `app/main/processo_api.ts` (novo), `testes/processo_api.test.ts` (novo)
  - Contexto: `subir_api({ fork, caminho, env, cwd, timeout_ms = 20000 })` resolve em `pronta` e rejeita em `erro` ou timeout (mensagem pt-BR); `parar_api(filho, { espera_ms = 10000 })` envia `parar`, espera `exit` e chama `kill()` no estouro. Sem importar `electron` (testável em node; o main injeta `utilityProcess.fork`).
  - Teste primeiro: os 4 cenários com um filho falso (EventEmitter) e timers falsos do vitest
  - Feito quando: teste novo verde

- [x] 5.4 Protocolo `app://gangoy` para o renderer empacotado
  - Modelo: sonnet
  - Cobre: api-no-electron — Protocolo do app não sai da pasta
  - Ler antes: `app/main/index.ts` (grep `loadFile`), design.md D4; Context7 para `protocol.handle` e `registerSchemesAsPrivileged` (Electron 45)
  - Arquivos: `app/main/protocolo_app.ts` (novo), `testes/protocolo_app.test.ts` (novo)
  - Contexto: função pura `resolver_arquivo_protocolo(url, pasta_renderer)` devolve o caminho do arquivo ou `null` (fora da pasta); `/` vira `index.html`. `registrar_protocolo_app(pasta)` usa `protocol.handle` + `net.fetch(pathToFileURL(...))` e responde 404 para `null`.
  - Teste primeiro: `app://gangoy/index.html` resolve; `app://gangoy/assets/a.js` resolve; `app://gangoy/../../package.json` e `%2e%2e` dão `null`
  - Feito quando: teste novo verde

- [x] 5.5 Ligar API, protocolo e encerramento no `index.ts`
  - Modelo: opus
  - Cobre: api-no-electron — API iniciada pelo Electron no app empacotado; Encerramento da API ao fechar o app
  - Ler antes: `app/main/index.ts`, `app/main/processo_api.ts`, `app/main/protocolo_app.ts`, `app/main/sessao.ts`, design.md D4, D9, D10 e D12
  - Arquivos: `app/main/index.ts`, `app/main/ambiente_api.ts` (novo), `testes/ambiente_api.test.ts` (novo)
  - Contexto: `ambiente_api.ts` monta, de forma pura, o `env` e o `cwd` da API: raiz = `dirname(exe)` empacotado ou `cwd` com `GANGOY_SUBIR_API=1`; `GANGOY_DIR_MIGRATIONS` = `resourcesPath/banco/migrations` empacotado; `GANGOY_WORKSPACE_PADRAO` = `Documentos/GangoyVideosWorkspace` empacotado; `GANGOY_ORIGENS=app://gangoy`. No `index.ts`: `registerSchemesAsPrivileged` antes do `ready`; com `app.isPackaged || GANGOY_SUBIR_API==='1'`, sobe a API e carrega `app://gangoy/index.html`; erro → `dialog.showErrorBox('Gangoy Vídeos', mensagem)` e `app.quit()`; `before-quit` com `preventDefault` uma vez → `parar_api` → `app.quit()`.
  - Teste primeiro: `ambiente_api` nos modos empacotado e `GANGOY_SUBIR_API`, com caminhos falsos
  - Feito quando: teste novo verde, `npm run typecheck` sem erro novo e `npm run build` ok

- [x] 5.6 Encerrar o ComfyUI lançado pela API
  - Modelo: sonnet
  - Cobre: auto-abrir-comfyui — Encerramento do ComfyUI lançado pela API (cenários automatizados)
  - Ler antes: `grep -rn "spawn(" backend --include=*.ts`, `backend/servidor.ts` (grep `iniciar_processo` e `parar: async`), `backend/modulos/servico_comfyui.ts` (grep `auto_ligar_comfyui`), `backend/modulos/executar_ffmpeg.ts:100-108` (uso de `taskkill`), design.md D10
  - Arquivos: `backend/servidor.ts`, `backend/modulos/processo_comfyui.ts` (novo: registro do PID e `encerrar_comfyui(encerrador)`), `testes/processo_comfyui.test.ts` (novo)
  - Contexto: todo `spawn` do ComfyUI no backend registra o PID; `parar()` da instância iniciada por `iniciar_servidor` chama `encerrar_comfyui` (encerrador real: `taskkill /PID <pid> /T /F` no Windows, `process.kill` fora dele).
  - Teste primeiro: os 2 cenários automatizados com encerrador falso
  - Feito quando: teste novo e `npm test` verdes

- [x] 5.7 [MANUAL] App de preview sobe e fecha a API sozinho
  - Conferido em 2026-11-20 com `npm run build` + `GANGOY_SUBIR_API=1` (`electron-vite preview` e `electron .`): a API subiu pelo utilityProcess (401 sem token), lançou o ComfyUI, a janela abriu em `app://gangoy/index.html#/projetos` com o token na ponte, listando os projetos e a miniatura (lido via CDP). Ao fechar a janela (WM_CLOSE), API (8787), ComfyUI (8188) e Electron encerraram em 1 s.
  - Modelo: usuário
  - Cobre: api-no-electron — App empacotado sem terminal; Nada fica para trás; auto-abrir-comfyui — Fechar o app encerra o ComfyUI
  - Roteiro: 1) feche qualquer `npm run dev`; 2) em `powershell`, na raiz: `npm run build; $env:GANGOY_SUBIR_API='1'; npm run preview`; 3) o app abre e lista os projetos; crie um projeto de teste; 4) espere o ComfyUI subir (`netstat -ano | findstr 8188`); 5) feche o app; 6) `netstat -ano | findstr "8787 8188"` não mostra nada ouvindo; 7) anote o resultado aqui.
  - O agente: roda `npm test` e `npm run typecheck`, avisa o usuário, mostra o roteiro e para.

## 6. Instalador NSIS

- [x] 6.1 Instalar o electron-builder e gerar o instalador
  - Modelo: sonnet
  - Cobre: instalador-windows — Instalação por usuário sem administrador (Gerar o instalador)
  - Ler antes: `package.json`, design.md D12; Context7 para a configuração `nsis` e `extraFiles`/`extraResources` do electron-builder
  - Arquivos: `package.json`, `electron-builder.yml` (novo), `testes/instalador_config.test.ts` (novo), `.gitignore` (acrescentar `dist/`)
  - Contexto: download permitido só aqui: `npm i -D electron-builder`. Script `"dist": "electron-vite build && electron-builder --win nsis"`. Config: `appId`, `productName`, `directories.output: dist`, `files: [out/**, package.json]`, `extraResources: banco/migrations`, `extraFiles: ferramentas/tts/** → ferramentas/tts`, `nsis: { oneClick: false, perMachine: false, allowToChangeInstallationDirectory: false }`.
  - Teste primeiro: ler o YAML (parse simples ou regex) e conferir `perMachine: false`, `extraResources` com `banco/migrations` e `extraFiles` com `ferramentas/tts`
  - Feito quando: teste verde e `npm run dist` gera `dist/*Setup*.exe`

- [x] 6.2 Preservar `ferramentas\` nas atualizações
  - Modelo: opus
  - Cobre: instalador-windows — Ferramentas na pasta de instalação (Atualização mantém ferramentas; Desinstalação preserva o workspace)
  - Ler antes: `electron-builder.yml`, design.md D12; Context7 para as macros `customRemoveFiles` e `isUpdated` do NSIS do electron-builder (confirme os nomes antes de escrever)
  - Arquivos: `build/installer.nsh` (novo), `electron-builder.yml` (`nsis.include`), `testes/instalador_config.test.ts`
  - Contexto: em atualização, remover tudo de `$INSTDIR` menos `ferramentas`; na desinstalação, remover tudo (o workspace fica em Documentos). Se as macros não existirem como esperado, pare e pergunte (D13: o grupo pode virar outra change).
  - Teste primeiro: o teste de config confere `nsis.include` apontando para `build/installer.nsh` e que o `.nsh` define `customRemoveFiles` e cita `ferramentas`
  - Feito quando: teste verde e `npm run dist` sem erro

- [ ] 6.3 [MANUAL] Instalar, usar, atualizar e desinstalar
  - Modelo: usuário
  - Cobre: instalador-windows — Instalar sem UAC; Ferramenta instalada no lugar certo; Atualização mantém ferramentas; Desinstalação preserva o workspace; api-no-electron — App empacotado sem terminal; seguranca-local — Site externo no navegador do usuário
  - Roteiro: 1) feche o `npm run dev`; rode `dist\*Setup*.exe`: sem pedido de administrador, instala em `%LOCALAPPDATA%\Programs\`; 2) abra o app pelo atalho; escolha um workspace de teste; crie um projeto; 3) no painel Ferramentas, instale o ffmpeg e confira `<instalação>\ferramentas\ffmpeg\`; 4) no Chrome em `https://example.com`, console: `fetch('http://127.0.0.1:8787/api/projetos')` falha; 5) suba a versão em `package.json` (ex.: 0.1.1), rode `npm run dist`, instale por cima: `ferramentas\ffmpeg` continua e o painel mostra ok; 6) feche o app: `netstat -ano | findstr 8787` vazio; 7) desinstale: a pasta de instalação some e o workspace de teste continua; 8) volte a versão do `package.json` e salve prints em `openspec/changes/endurecer-app/evidencias/`.
  - O agente: roda `npm test`, avisa o usuário, mostra o roteiro e para.
  - **Adiada (2026-11-20, decisão do usuário):** roda só quando o usuário der o ok para a primeira versão. O roteiro foi copiado para `docs/003-reanalise/roadmap.md` ("Pendente para o lançamento"). O instalador 0.1.0 foi gerado e não foi executado.

## 7. Verificação final

- [x] 7.1 Suíte completa e conferência dos cenários
  - Modelo: haiku
  - Cobre: todos os requisitos da change
  - Ler antes: `openspec/changes/endurecer-app/specs/*/spec.md` (só os títulos de cenário: `grep -rn "#### Scenario" openspec/changes/endurecer-app/specs`)
  - Arquivos: `openspec/changes/endurecer-app/tasks.md`
  - Teste primeiro: não se aplica
  - Feito quando: `npm test` e `npm run typecheck` verdes, `openspec validate endurecer-app --strict` passa, cada cenário tem teste ou tarefa [MANUAL] confirmada, e `graphify update .` rodou
  - Estado (2026-11-20): suíte 942/942 (159 arquivos), typecheck 0, `--strict` válido e `graphify update .` rodado. Os cenários do instalador ficam cobertos pela 6.3 [MANUAL], adiada para o lançamento; os demais têm teste ou conferência registrada (4.5, 5.7).

## Workflow follow-up

- Depois do 7.1 e das tarefas [MANUAL] confirmadas: `/opsx:archive endurecer-app`.
