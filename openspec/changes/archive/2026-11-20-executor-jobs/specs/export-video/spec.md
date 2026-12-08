## MODIFIED Requirements

### Requirement: Progresso da exportação
O sistema SHALL reportar o progresso do job `exportar` via SSE, com status "pendente", "executando", "concluido", "erro" ou "interrompido", progresso proporcional às cenas já processadas (cena i de N mais a costura final) e etapa "Cena i de N" ou "Juntando clipes". Ao cancelar, o processo ffmpeg em curso SHALL ser encerrado.

#### Scenario: Progresso por cena (teste automatizado)
- **WHEN** o job `exportar` processa um projeto de 2 cenas com ffmpeg falso
- **THEN** o barramento recebe etapas "Cena 1 de 2", "Cena 2 de 2" e "Juntando clipes" com progresso crescente, e o job conclui com 100

#### Scenario: Progresso da exportação (F2, verificação na tela)
- **WHEN** o usuário aciona "Exportar MP4"
- **THEN** a tela mostra a porcentagem e a etapa enquanto o job executa e, ao concluir, o caminho `projetos/<alias>/video_final.mp4` e o tamanho do arquivo
