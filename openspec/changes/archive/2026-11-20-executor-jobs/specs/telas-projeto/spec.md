## ADDED Requirements

### Requirement: Progresso por cena nas etapas Render e Voz
As etapas Render e Voz SHALL mostrar, em cada cena, o estado derivado dos jobs cuja `referencia` aponta para aquela cena do projeto atual (último job por tipo), com o componente `progresso_job` quando há job pendente ou em execução, sem contar jobs globais e sem polling periódico. O estado SHALL sobreviver a recarregar a página, porque vem de `GET /api/jobs` mais o SSE.

#### Scenario: Estado por cena derivado da referência (teste automatizado)
- **WHEN** o store da fila tem `imagem:<id>:cena_2` concluído, `video:<id>:cena_2` executando com 50 % e jobs de outro projeto
- **THEN** `projeto_atual` expõe a cena 2 em vídeo com 50 %, as demais sem job, e ignora os jobs do outro projeto

#### Scenario: Render com progresso e cancelar (verificação na tela)
- **WHEN** o usuário clica "Renderizar tudo" e depois "Cancelar" numa cena em execução
- **THEN** cada cena mostra porcentagem e etapa ao vivo, e a cena cancelada fica "Interrompida" com opção de retomar
