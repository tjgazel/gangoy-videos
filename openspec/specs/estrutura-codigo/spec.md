# estrutura-codigo Specification

## Purpose
Define onde fica cada parte do código do servidor, do Electron e dos testes, para que um humano encontre pela funcionalidade os arquivos que precisa manter e para que um teste impeça a estrutura de se desorganizar.

## Requirements

### Requirement: Servidor organizado por funcionalidade
Todo arquivo `.ts` do servidor SHALL ficar numa pasta de primeiro nível de `backend/` que seja uma funcionalidade conhecida (`canais`, `projetos`, `roteiro`, `documento`, `traducao`, `personagens`, `voz`, `midia`, `montagem`, `linha_do_tempo`, `referencias`, `radar`, `modelos`, `comfyui`, `ollama`, `fila`, `sistema`, `ferramentas`, `provedores`, `formatos`, `pacote`) ou o `nucleo`. Nenhum arquivo SHALL ficar solto em `backend/` nem em subpastas dessas pastas.

#### Scenario: Varredura das pastas do servidor (teste automatizado)
- **WHEN** o teste lista os arquivos de `backend/`
- **THEN** cada arquivo está em `backend/<pasta>/<arquivo>.ts`, com `<pasta>` na lista combinada, e não existem `backend/modulos/`, `backend/rotas/` nem `backend/contratos/`

#### Scenario: Pasta vazia ou desconhecida (teste automatizado)
- **WHEN** o teste compara as pastas de `backend/` com a lista combinada
- **THEN** as duas listas são iguais: nenhuma pasta da lista está vazia e nenhuma pasta fora da lista existe

### Requirement: Nomes de arquivo únicos e rotas padronizadas
Cada nome de arquivo SHALL aparecer uma única vez em todo o `backend/`, para que a busca pelo nome leve a um só arquivo. Todo arquivo que registra rotas HTTP SHALL se chamar `rotas_<assunto>.ts` e nenhum outro arquivo SHALL usar esse prefixo.

#### Scenario: Nomes repetidos (teste automatizado)
- **WHEN** o teste agrupa os arquivos de `backend/` pelo nome
- **THEN** nenhum nome aparece em duas pastas

#### Scenario: Arquivos de rotas (teste automatizado)
- **WHEN** o teste procura os arquivos de `backend/` que registram rotas HTTP (chamadas `app.get(`, `app.post(`, `router.put(` e afins, com os verbos `get`, `post`, `put`, `patch` e `delete`)
- **THEN** o conjunto é exatamente o dos arquivos `rotas_*.ts`, mais `nucleo/servidor.ts`

### Requirement: Núcleo sem dependência das funcionalidades
Os arquivos de `backend/nucleo/`, exceto `servidor.ts`, SHALL importar apenas outros arquivos do núcleo, `compartilhado/` ou pacotes. Só o `servidor.ts` junta as funcionalidades.

#### Scenario: Imports do núcleo (teste automatizado)
- **WHEN** o teste lê os imports relativos de cada arquivo de `backend/nucleo/` exceto `servidor.ts`
- **THEN** todos apontam para `backend/nucleo/` ou `compartilhado/`

### Requirement: Código do Electron numa pasta só
O código do processo principal, do preload, da entrada da API no processo filho, dos scripts de desenvolvimento do app e do instalador SHALL ficar em `electron/` (`main/`, `preload/`, `api/`, `scripts/`, `instalador/`). As pastas `app/`, `scripts/` e `build/` SHALL NOT existir na raiz.

#### Scenario: Pastas do Electron (teste automatizado)
- **WHEN** o teste lê a raiz do projeto, o `package.json`, o `electron-builder.yml` e as entradas `main` e `preload` do `electron.vite.config.ts`
- **THEN** `app/`, `scripts/` e `build/` não existem e todos os caminhos citados apontam para arquivos existentes em `electron/` ou `backend/`

#### Scenario: App sobe igual (verificação na tela)
- **WHEN** o usuário roda `npm run dev` e, depois, abre o app gerado por `npm run build` com `npm run preview`
- **THEN** a janela abre, a API responde, a lista de canais aparece e a troca de workspace reinicia a API como antes

### Requirement: Testes espelham as pastas do servidor
Cada subpasta de `testes/backend/` SHALL ter o mesmo nome de uma pasta de `backend/`, e cada pasta de `backend/` SHALL ter a sua pasta de testes. Testes do Electron SHALL ficar em `testes/electron/`.

#### Scenario: Espelho dos testes (teste automatizado)
- **WHEN** o teste compara as subpastas de `testes/backend/` com as pastas de `backend/`
- **THEN** os dois conjuntos de nomes são iguais e não há arquivo de teste solto em `testes/backend/`

#### Scenario: Testes do Electron (teste automatizado)
- **WHEN** o teste procura, fora de `testes/electron/`, arquivos de teste que importam `electron/`
- **THEN** nenhum é encontrado

### Requirement: Pastas da raiz e código compartilhado
A raiz do repositório SHALL ter só as pastas combinadas; pastas ignoradas pelo `.gitignore` não contam. Código usado por mais de um lado (frontend, backend, Electron ou a composição do vídeo do Remotion) SHALL ficar em `compartilhado/`, que SHALL NOT importar `backend/`, `frontend/`, `electron/` nem o alias `@/`.

#### Scenario: Pasta nova na raiz (teste automatizado)
- **WHEN** o teste lista as pastas da raiz versionadas ou novas não ignoradas
- **THEN** elas são exatamente `backend/`, `banco/`, `compartilhado/`, `electron/`, `ferramentas/`, `frontend/`, `openspec/`, `testes/`, `.claude/`, `.dsh/` e `.opencode/`, e uma pasta a mais faz o teste falhar

#### Scenario: Código compartilhado (teste automatizado)
- **WHEN** o teste lista as subpastas de `compartilhado/` e os imports dos seus arquivos
- **THEN** as subpastas são `contratos` (contratos zod) e `video` (composição do Remotion, usada na prévia e no render), e nenhum arquivo importa `backend/`, `frontend/`, `electron/` ou `@/`
