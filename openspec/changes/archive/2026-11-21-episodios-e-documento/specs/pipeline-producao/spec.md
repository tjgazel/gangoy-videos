# Spec Delta

## MODIFIED Requirements

### Requirement: Prontidão da etapa montagem
A etapa `montagem` da pipeline SHALL ter `total` igual ao número de episódios do projeto e `feitas` igual ao número de episódios com o vídeo final atualizado. O vídeo final de um episódio é `video_final_ep<n>.mp4`, ou `video_final.mp4` quando há um episódio só. Ele está atualizado quando existe e é mais novo que todos os `video.mp4` e `audio.wav` das cenas daquele episódio. A etapa SHALL ficar `pronta` somente com todos os episódios atualizados. Sem nenhum final SHALL ficar `pendente`; com algum final mais antigo que esses arquivos SHALL ficar `pendente` com `motivo` "desatualizado — exporte de novo". As regras de bloqueio do roadmap continuam valendo.

#### Scenario: Final atualizado (change 6, teste automatizado)
- **WHEN** render e voz estão prontos e `video_final.mp4` é mais novo que todos os clipes e áudios
- **THEN** a etapa `montagem` vem `pronta`

#### Scenario: Final desatualizado (change 6, teste automatizado)
- **WHEN** um `audio.wav` foi regravado depois do `video_final.mp4`
- **THEN** a etapa `montagem` vem `pendente` com motivo "desatualizado — exporte de novo"

#### Scenario: Aviso no stepper (change 6, verificação na tela)
- **WHEN** o usuário sintetiza de novo a voz de uma cena depois de exportar
- **THEN** o stepper e a etapa Montagem mostram o aviso de desatualizado

#### Scenario: Contagem por episódio (teste automatizado)
- **WHEN** um projeto com 3 episódios tem só `video_final_ep1.mp4` e `video_final_ep3.mp4` atualizados
- **THEN** a etapa `montagem` vem `pendente` com `feitas` 2 e `total` 3
