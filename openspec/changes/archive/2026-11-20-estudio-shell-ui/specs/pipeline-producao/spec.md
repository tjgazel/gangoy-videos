# Spec Delta

## REMOVED Requirements

### Requirement: Checklist de prontidão de projeto
**Reason**: Substituído por "Indicadores de status por etapa", com etapas, estados e motivo definidos no roadmap §5 e cenários marcados.
**Migration**: O stepper do projeto passa a mostrar os indicadores; nada a migrar em dados.

### Requirement: Habilitação dinâmica de ações de workflow
**Reason**: A regra "render exige voz" contradiz o roadmap §5 (voz não bloqueia render). Substituído por "Bloqueio de etapas pelas anteriores".
**Migration**: Etapas bloqueadas passam a vir de `GET /api/projetos/:id/pipeline`.

## ADDED Requirements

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
