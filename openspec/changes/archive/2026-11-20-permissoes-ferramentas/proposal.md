# Proposal

## Why

As ferramentas executáveis do app (ffmpeg e o Python embutido, que roda o Kokoro) são processos
separados. Na verificação real da change `video-ken-burns`, o ffmpeg falhou com "Permission denied"
ao gravar em `D:\GangoyVideosWorkspace`. A causa é que a pasta do projeto tinha rótulo de integridade
**Baixo** (herdado por `ferramentas/`): os executáveis rodam em integridade baixa e não gravam em
pastas de integridade média. O Node grava normalmente, então o problema só aparece na hora de gerar
vídeo, voz ou export, longe da causa.

Pedido do usuário: verificar e ajustar a permissão sempre que o local do workspace for definido ou
redefinido, e na instalação, atualização ou verificação de qualquer ferramenta no painel Ferramentas.

## What Changes

- **Sonda de escrita:** cada ferramenta executável grava e apaga um arquivo de teste no workspace atual.
- **Ajuste automático:** se a sonda falhar por permissão no Windows, o app corrige a causa na
  origem, aplicando integridade **Média** em `ferramentas/` (`icacls … /setintegritylevel (OI)(CI)M /T /C`),
  e sonda de novo.
- **Pontos de disparo:** `PUT /api/workspace` (primeiro uso e troca de local), instalar e verificar
  ferramenta (`POST /api/ferramentas/:nome/instalar|verificar`) e `GET /api/ferramentas`.
- **Tela:** cada card de ferramenta executável mostra a linha "Gravação no workspace" (ok, ajustada
  ou falhou, com o comando manual e o motivo); o primeiro uso mostra o resultado ao confirmar o local.

## Fora do escopo

- macOS e Linux (a sonda roda, mas o ajuste por rótulo de integridade é só no Windows).
- Copiar as ferramentas para outra pasta.
- Migração do workspace (change `migrar-workspace`, que deve chamar esta mesma verificação).

## Revisão após a verificação real (2026-11-20)

O `icacls` sem elevação responde "Acesso negado": o Windows deixa um usuário comum **baixar** o
rótulo de integridade, mas **elevar** de Baixo para Médio exige administrador. Decisões do usuário:
- **Os dois caminhos:** (1) contorno sem administrador — ffmpeg e Python gravam numa pasta temporária
  dentro de `ferramentas/` e o Node move o resultado para o workspace; (2) botão "Ajustar permissões
  (administrador)" que abre o UAC e roda o `icacls` elevado uma vez.
- **Versões:** o card de ferramenta já instalada esconde "Instalar" e mostra "Atualizar para X" só
  quando houver versão mais nova (ffmpeg pelo gyan.dev, ComfyUI pelo GitHub, Kokoro pelo PyPI). O
  Python embutido fica fixo em 3.11.9 (trocar quebraria o torch) e o Ollama não é instalado pelo app.
