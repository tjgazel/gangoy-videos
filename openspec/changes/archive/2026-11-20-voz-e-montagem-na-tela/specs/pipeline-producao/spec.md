## ADDED Requirements

### Requirement: Prontidão da etapa montagem
A etapa `montagem` da pipeline SHALL ficar `pronta` somente quando `video_final.mp4` existe e é mais novo que todos os `video.mp4` e `audio.wav` das cenas. Sem o final SHALL ficar `pendente`; com o final mais antigo que algum desses arquivos SHALL ficar `pendente` com `motivo` "desatualizado — exporte de novo". As regras de bloqueio do roadmap continuam valendo.

#### Scenario: Final atualizado (change 6, teste automatizado)
- **WHEN** render e voz estão prontos e `video_final.mp4` é mais novo que todos os clipes e áudios
- **THEN** a etapa `montagem` vem `pronta`

#### Scenario: Final desatualizado (change 6, teste automatizado)
- **WHEN** um `audio.wav` foi regravado depois do `video_final.mp4`
- **THEN** a etapa `montagem` vem `pendente` com motivo "desatualizado — exporte de novo"

#### Scenario: Aviso no stepper (change 6, verificação na tela)
- **WHEN** o usuário sintetiza de novo a voz de uma cena depois de exportar
- **THEN** o stepper e a etapa Montagem mostram o aviso de desatualizado
