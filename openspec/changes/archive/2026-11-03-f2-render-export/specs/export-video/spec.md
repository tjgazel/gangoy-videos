# Spec Delta

## Purpose
Stitch de todos os clipes de cena em um único MP4 via ffmpeg (Python embutido),
como job na fila com status via SSE, salvo no workspace.

## ADDED Requirements

### Requirement: Exportação de MP4 final
O sistema SHALL executar um job `exportar` na fila que junta os clipes na ordem
das cenas, usando ffmpeg via Python embutido, e SHALL gravar o arquivo
`video_final.mp4` em `projetos/<alias>/`. O job SHALL ser executado somente
quando todas as cenas do projeto tenham `video.mp4` presente.

#### Scenario: Exportação com todos os clipes (F2, teste automatizado)
- **WHEN** um job `exportar` é executado com todos os `video.mp4` presentes no workspace
- **THEN** o arquivo `projetos/<alias>/video_final.mp4` é criado com todos os clipes
  na ordem das cenas

#### Scenario: Cena sem vídeo (F2, teste automatizado)
- **WHEN** o usuário aciona "Exportar MP4" com cenas ainda sem `video.mp4`
- **THEN** a UI exibe mensagem em pt-BR indicando quais cenas faltam e o job
  NÃO é enfileirado

### Requirement: Progresso da exportação
O sistema SHALL reportar o progresso do job `exportar` via SSE, com status
"pendente", "executando" ou "concluido"/"erro".

#### Scenario: Progresso da exportação (F2, verificação na tela)
- **WHEN** o usuário aciona "Exportar MP4" na tela Render
- **THEN** o botão mostra indicador de progresso enquanto o job executa e,
  ao concluir, o caminho `projetos/<alias>/video_final.mp4` e o tamanho do
  arquivo são exibidos
