# pipeline-producao Specification

## Purpose
Gerencia visualmente o fluxo de produção de um projeto, acompanhando as etapas de Enredo, Voz, Imagem e Renderização.

## Requirements

### Requirement: Indicadores de status por etapa
O sistema SHALL apresentar um indicador de status para cada etapa do pipeline de produção de um projeto. As etapas SHALL ser `roteiro`, `personagens`, `cenas`, `voz`, `render` e `montagem`, cada uma com estado (`bloqueada`, `pendente`, `andamento`, `pronta`, `erro`), contagem `feitas/total` e, quando bloqueada, o motivo em pt-BR.

#### Scenario: Etapas de um projeto com roteiro (verificação na tela)
- **WHEN** um usuário abre um projeto com roteiro gerado e sem áudio
- **THEN** o stepper mostra Roteiro, Personagens e Cenas como prontas, Voz e Render como pendentes e Montagem como bloqueada, cada uma com texto e ícone além da cor

### Requirement: Bloqueio de etapas pelas anteriores
O sistema SHALL habilitar ou desabilitar as etapas de produção com base nas etapas anteriores, segundo o roadmap §5: `personagens` e `cenas` exigem `roteiro` pronto; `voz` exige `cenas`; `render` exige `cenas` (voz não bloqueia render); `montagem` exige `render` e `voz` prontos.

#### Scenario: Render liberado sem voz (teste automatizado)
- **WHEN** o projeto tem cenas e nenhum `audio.wav`
- **THEN** a etapa `render` não está bloqueada e a etapa `montagem` está bloqueada com motivo citando a voz

#### Scenario: Exportação habilitada (teste automatizado)
- **WHEN** todas as cenas têm `video.mp4` e `audio.wav`
- **THEN** a etapa `montagem` fica `pendente` (ou `pronta` se `video_final.mp4` existir) e o botão "Exportar" fica habilitado

### Requirement: Pipeline calculada no backend
`GET /api/projetos/:id/pipeline` SHALL devolver `{ etapas: Etapa[] }` no formato do roadmap §5, calculado a partir do banco e dos arquivos do workspace do projeto. Projeto inexistente SHALL responder 404 no formato de erro padrão.

#### Scenario: Projeto recém-criado (teste automatizado)
- **WHEN** a rota é chamada para um projeto sem enredo
- **THEN** responde 200 com `roteiro` pendente e as demais etapas bloqueadas, com motivo "Gere o roteiro primeiro."

#### Scenario: Contagem de voz e render (teste automatizado)
- **WHEN** o projeto tem 3 cenas, 2 com `audio.wav` e 3 com `video.mp4`
- **THEN** `voz` vem `pendente` com `feitas: 2, total: 3` e `render` vem `pronta` com `feitas: 3, total: 3`

#### Scenario: Erro de síntese (teste automatizado)
- **WHEN** o último job `sintetizar_voz` de alguma cena terminou em erro e nenhum está executando
- **THEN** a etapa `voz` vem com estado `erro`

#### Scenario: Projeto inexistente (teste automatizado)
- **WHEN** a rota é chamada com um id que não existe
- **THEN** responde 404 com `{ erro: 'Projeto não encontrado.' }`

### Requirement: Stepper de etapas com bloqueio
O projeto SHALL exibir um stepper com as seis etapas. Clicar numa etapa liberada SHALL navegar para ela; uma etapa bloqueada SHALL mostrar o motivo e não navegar.

#### Scenario: Etapa bloqueada não navega (teste automatizado)
- **WHEN** o usuário clica em Montagem bloqueada
- **THEN** a rota não muda e o motivo do bloqueio fica visível

#### Scenario: Abrir o projeto na etapa certa (teste automatizado)
- **WHEN** o usuário acessa `/projetos/:id` com roteiro, personagens e cenas prontos
- **THEN** é redirecionado para `/projetos/:id/voz`, a primeira etapa nem pronta nem bloqueada

### Requirement: Etapa render contada por vídeo
A etapa `render` da pipeline do projeto SHALL contar como `feitas` o número de cenas com
`video.mp4` e como `total` o número de cenas, e SHALL ficar `pronta` somente quando todas as
cenas têm `video.mp4`. Cenas só com imagem SHALL NOT tornar a etapa pronta.

#### Scenario: Só imagens (teste automatizado)
- **WHEN** todas as 3 cenas têm `imagem.png` e nenhuma tem `video.mp4`
- **THEN** a etapa `render` vem com `feitas: 0`, `total: 3` e estado diferente de `pronta`

#### Scenario: Todos os vídeos (teste automatizado)
- **WHEN** as 3 cenas têm `video.mp4`
- **THEN** a etapa `render` vem `pronta` com `feitas: 3` e `total: 3`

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
