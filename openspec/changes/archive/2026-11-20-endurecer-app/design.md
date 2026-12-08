# Design

## Context

- A API (Express 5) escuta em `127.0.0.1:8787` e responde CORS `*` (`backend/servidor.ts`, grep
  `cors_local`). Em dev, `npm run dev` sobe a API com `tsx backend/servidor.ts` e o Electron com
  `electron-vite dev` via `concurrently`; o renderer vem de `http://localhost:5173`. No build, o
  main carrega `out/renderer/index.html` por `loadFile` (origem `file://`, header `Origin: null`).
- O frontend tem um único cliente HTTP (`frontend/src/api.ts`, função `request`) e base em
  `frontend/src/config.ts`. Fora dele, só `new EventSource` em `stores/fila.ts` e `url_midia`
  (usada em `<img>`, `<video>`, `<audio>`). O router usa hash (`createWebHashHistory`).
- 37 arquivos de teste criam o servidor com `criar_servidor` e chamam as rotas sem token.
- `process.cwd()`, `8188`, `11434` e `python.exe` aparecem em 14 arquivos do backend.
- Só `personagens` e `cenas` têm FK (`projetos(id) ON DELETE CASCADE`); `jobs.projeto_id` não tem.
- `electron-builder` não está nas dependências.

## Goals / Non-Goals

**Goals:** bloquear chamadas de sites externos sem quebrar `npm run dev` nem o navegador embutido;
app empacotado autossuficiente; nenhum caminho do backend dependendo do diretório atual.

**Non-Goals:** proteger contra malware rodando como o mesmo usuário (ele lê o ambiente e os
arquivos do app); TLS na API local.

## Decisions

**D1. Token de sessão em header `X-Gangoy-Token`, 32 bytes aleatórios por execução.**
Comparação em tempo constante (`timingSafeEqual`). Toda rota exige o token, inclusive `/status`;
só o preflight `OPTIONS` passa sem ele. Resposta 401 no formato de erro padronizado, em pt-BR.
Alternativa descartada: só CORS restrito. CORS não impede requisições simples (form POST,
`no-cors`) nem DNS rebinding; o token impede.

**D2. SSE e mídia levam o token na query `t`, só em `GET /api/eventos` e `GET /api/midia/*`.**
`EventSource`, `<img>`, `<video>` e `<audio>` não enviam header. Em qualquer outra rota o token
na query é ignorado (401). Alternativas descartadas: cookie `SameSite` (em dev o renderer em
`localhost:5173` e a API em `127.0.0.1:8787` são sites diferentes, e cookie para `app://` exige
mais configuração); proxy do Vite com mesma origem (o app empacotado precisaria que a API
servisse o renderer). Risco aceito: o token aparece em URL local, sem log de acesso e sem
`Referer` para fora (essas requisições só vão à API).

**D3. Origem restrita além do token.** Lista em `Config.origens_permitidas`: dev
`http://localhost:5173` e `http://127.0.0.1:5173`; empacotado `app://gangoy`. Requisição com
header `Origin` fora da lista recebe 403 antes do token; requisição sem `Origin` (main do
Electron, curl, testes) segue para a checagem do token. Para origem permitida, a resposta traz
`Access-Control-Allow-Origin` com a própria origem, `Vary: Origin` e
`Access-Control-Allow-Headers: Content-Type, X-Gangoy-Token`. O Vite fica com `strictPort: true`
para a porta não variar.

**D4. Renderer empacotado por protocolo `app://gangoy`.** `protocol.registerSchemesAsPrivileged`
(standard, secure, supportFetchAPI) antes do `ready` e `protocol.handle('app', ...)` servindo
`out/renderer`, recusando caminho que saia da pasta. Assim a origem é única (`app://gangoy`) e não
`null`, que também é enviada por iframes com sandbox de qualquer site. O hash router dispensa
fallback de rotas.

**D5. Entrega do token ao renderer.** O main guarda o token e responde
`ipcMain.on('sessao:token')`; o preload lê com `ipcRenderer.sendSync` e expõe
`window.gangoy.token` (síncrono, funciona com sandbox). Fora do Electron (navegador embutido em
dev), o frontend lê `<meta name="gangoy-token">`, injetado no `index.html` só pelo dev server (plugin
do Vite com `apply: 'serve'`); outra origem não lê esse HTML (mesma origem).
`frontend/src/config.ts` ganha `obter_token()`: ponte, depois meta, depois `''`.

**D6. Token em dev.** `npm run dev` passa a ser `node scripts/dev.cjs`: gera o token e roda o
mesmo `concurrently` com `GANGOY_TOKEN` no ambiente da API, do Electron e do Vite. `dev:api` sozinho
sem `GANGOY_TOKEN` gera um token e o imprime no console (para curl). O boot real
(`iniciar_servidor`) nunca sobe sem token.

**D7. Testes sem token por injeção explícita.** `DepsServidor.seguranca` é opcional; ausente,
`criar_servidor` não checa token nem origem (os 37 testes seguem iguais). O único caminho de boot
real (`iniciar_servidor`) sempre passa `seguranca`, e um teste garante isso. Alternativa
descartada: exigir o token em todos os testes (edição em massa sem ganho).

**D8. `Config` em `backend/config.ts`.** `carregar_config(env, cwd)` é pura e devolve: `porta_api`
(8787), `url_ollama` (11434), `url_comfyui` (8188), `raiz_app` (`GANGOY_RAIZ_APP` ou `cwd`),
`dir_ferramentas`, `caminho_python`, `dir_comfyui`, `script_tts`, `dir_migrations`
(`GANGOY_DIR_MIGRATIONS` ou `<raiz>/banco/migrations`), `workspace_padrao`
(`GANGOY_WORKSPACE_PADRAO` ou `<raiz>/GangoyVideosWorkspace`), `token` (`GANGOY_TOKEN` ou null) e
`origens_permitidas` (`GANGOY_ORIGENS` separado por vírgula ou a lista de dev). `config_padrao()`
memoriza a leitura de `process.env`. Os parâmetros `raiz` já injetáveis nos módulos continuam,
com padrão vindo do `Config`. Um teste de varredura impede `process.cwd()`, `8188`, `11434` e
`python.exe` fora de `config.ts`. O frontend continua com `API_BASE` (porta fixa 8787).

**D9. API no Electron via `utilityProcess.fork`.** Nova entrada `backend/entrada_electron.ts`,
empacotada pelo electron-vite como segundo entry do main (`out/main/api.js`). O main sobe a API
quando `app.isPackaged` ou `GANGOY_SUBIR_API=1` (permite testar com `npm run preview`), passa
`cwd` = raiz do app e o ambiente `GANGOY_TOKEN`, `GANGOY_RAIZ_APP`, `GANGOY_DIR_MIGRATIONS`,
`GANGOY_WORKSPACE_PADRAO` e `GANGOY_ORIGENS`. A API avisa `{ tipo: 'pronta' }` ou
`{ tipo: 'erro', mensagem }` por `process.parentPort`; o main só cria a janela depois de `pronta`
(timeout 20 s) e, em erro, mostra `dialog.showErrorBox` em pt-BR e sai. Em dev nada muda
(`concurrently`). Alternativa descartada: `child_process.fork` com `ELECTRON_RUN_AS_NODE`
(`utilityProcess` é o caminho suportado e sai junto com o app).

**D10. Encerramento.** No `before-quit`, o main impede a saída uma vez, envia `{ tipo: 'parar' }`,
espera o `exit` até 10 s, depois `kill()` e sai. A API, ao parar, encerra a árvore do ComfyUI
(`taskkill /PID <pid> /T /F` no Windows) só se ela mesma o lançou nesta execução; ComfyUI que já
estava ativo antes não é tocado. Isso substitui o "sobrevive à saída do app" do auto-início.
O Ollama nunca é encerrado.

**D11. Migrations e FK.** Cada migration roda em `BEGIN` / `COMMIT` com o `INSERT` em
`migrations`; erro faz `ROLLBACK` e lança erro com o nome do arquivo. `foreign_keys` fica desligado
durante as migrations (permite recriar tabela no futuro). Depois delas: `PRAGMA foreign_key_check`;
linhas órfãs de tabelas cuja FK tem `ON DELETE CASCADE` são apagadas (o cascade as teria apagado)
e a contagem vai para o log; se sobrar violação em FK sem cascade, o boot falha com mensagem
pt-BR em vez de apagar dado. Por fim, `PRAGMA foreign_keys = ON` na conexão (vale para as duas
chamadas de `abrir_banco`).

**D12. Instalador NSIS por usuário.** `electron-builder.yml`: `nsis.perMachine: false`,
`oneClick: false`, `allowToChangeInstallationDirectory: false` (fica em
`%LOCALAPPDATA%\Programs\<app>`, gravável sem UAC). `extraResources`: `banco/migrations`.
`extraFiles`: `ferramentas/tts/**` (único código-fonte dentro de `ferramentas/`). Raiz do app
empacotado = `path.dirname(app.getPath('exe'))`, então `ferramentas/` fica em
`<instalação>\ferramentas`. Workspace padrão empacotado = `Documentos\GangoyVideosWorkspace`
(nunca dentro da instalação, que a desinstalação apaga). `build/installer.nsh` sobrescreve
`customRemoveFiles` para, em atualização (`${isUpdated}`), apagar tudo menos `ferramentas\`;
na desinstalação de verdade, `ferramentas\` sai junto (é reinstalável; o workspace fica). Os
nomes exatos das macros são conferidos no Context7 na tarefa.

**D13. Tamanho.** A change cabe em 7 grupos pequenos. Se o grupo 6 (instalador) travar em
detalhes do NSIS, ele vira a change `instalador-windows` sem afetar os grupos 1 a 5.

## Risks / Trade-offs

- [`node:sqlite` indisponível no Node do Electron 45] → tarefa 5.2 confere antes de ligar a API
  no main; se faltar, para e pergunta.
- [Testes que inserem filhos sem projeto quebram com FK ligada] → tarefa 2.2 corrige até
  5 arquivos de teste; acima disso, para e propõe dividir.
- [`import.meta.url` em bundle CJS] → `dir_migrations` vem do `Config`, não de `import.meta`.
- [Atualização do NSIS apagar `ferramentas/` (GBs)] → `customRemoveFiles` + verificação manual
  6.3 com duas versões.
- [Token na query de mídia] → aceito (D2); só GET de leitura.
- [ComfyUI lançado pelo painel e não pelo auto-início] → a tarefa 5.6 localiza todos os `spawn`
  do ComfyUI e registra o PID no mesmo lugar.

## Migration Plan

Sem migração de dados além da limpeza de órfãos (D11), que é idempotente. Rollback: reverter a
change; o banco continua compatível (nenhuma coluna nova).
