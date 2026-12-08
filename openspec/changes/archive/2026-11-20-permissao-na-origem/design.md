## Context

A change `permissoes-ferramentas` tratou o sintoma: executáveis em integridade baixa não gravavam no workspace, que tem integridade média. A causa era o rótulo Baixo `(OI)(CI)(NW)` aplicado por um sandbox externo na raiz do repositório, que hoje funciona como diretório de instalação no desenvolvimento. O usuário trocou o rótulo para Médio. O `ffmpeg.exe`, o `python.exe` e o `electron.exe` herdaram Médio, e o ffmpeg do repositório grava no workspace (conferido).

## Goals / Non-Goals

**Goals:** gravação direta, uma checagem só, mensagem clara quando o problema voltar.
**Non-Goals:** mudar o local das ferramentas (ficam na pasta do app); alterar rótulos pelo app; o instalador (é da change `endurecer-app`).

## Decisions

**D1. Gravação direta.** Os jobs passam ao ffmpeg e ao Python o caminho final no workspace. A escrita atômica do export (D8 da change 6) continua: o ffmpeg grava `video_final.tmp.mp4` no próprio projeto e o Node renomeia o arquivo ao terminar sem erro. Em falha ou cancelamento, apaga o `.tmp` e preserva o final anterior.

**D2. Checagem única.**
- `verificar_gravacao(workspace)` roda o ffmpeg instalado (ou o Python, se não houver ffmpeg) para gravar e apagar um arquivo de teste na raiz do workspace.
- O resultado é `ok`, `falhou` (com `mensagem` e `sugestao`) ou `nao_aplicavel` (nenhuma ferramenta instalada).
- Os estados `ajustada` e `contornada` deixam de existir. O cache de 60 s por workspace continua.
- Roda ao definir o workspace, ao instalar, atualizar ou verificar uma ferramenta e ao listar ferramentas.

**D3. Sugestão com o caminho real.** "A pasta do app está com integridade baixa no Windows e as ferramentas não conseguem gravar no workspace. Em um PowerShell como administrador, rode: `icacls "<pasta do app>" /setintegritylevel "(OI)(CI)M"`". A pasta do app é `process.cwd()` no desenvolvimento. O app nunca executa o comando.

**D4. Erro de permissão nos jobs.** Função pura `erro_de_permissao(saida_stderr)`: reconhece "Permission denied" ou "PermissionError" e devolve um `ErroOperacional` com a mensagem e a sugestão do D3. Os jobs de Ken Burns, export e voz usam essa função.

**D5. Tela.**
- Sem a linha "Gravação no workspace" nos cards e sem o botão de administrador.
- Em Sistema, um `v-alert` único no topo das ferramentas, só quando a checagem falha.
- O primeiro uso mantém o aviso, adaptado ao resultado único.

**D6. Instalador por usuário (registro).** O NSIS do electron-builder deve instalar por usuário (`perMachine: false`, o padrão), em `%LOCALAPPDATA%\Programs\<app>`, para que o app grave em `ferramentas/` sem administrador. Fica no roadmap, na change `endurecer-app`.

## Risks / Trade-offs

- [O sandbox externo pode remarcar o repositório] → a checagem e o erro dos jobs mostram o comando na hora, em vez de uma falha espalhada.
- [Contrato de ferramentas muda (estados removidos)] → o frontend e os testes mudam na mesma change.
